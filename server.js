const express = require('express');
const multer = require('multer');
const { exec, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const util = require('util');
const execPromise = util.promisify(exec);

const app = express();
const upload = multer({ dest: 'uploads/' });

app.use(express.static('.'));
app.use(express.json());

if (!fs.existsSync('outputs')) {
    fs.mkdirSync('outputs');
}

const getVideoInfo = async (filePath) => {
    const cmd = `ffprobe -v quiet -print_format json -show_format -show_streams "${filePath}"`;
    const { stdout } = await execPromise(cmd);
    const data = JSON.parse(stdout);
    
    let videoStream = data.streams.find(s => s.codec_type === 'video');
    if (!videoStream && data.streams.length > 0) {
        videoStream = data.streams[0]; // Fallback
    }

    let fps = '30'; // fallback
    if (videoStream && videoStream.r_frame_rate) {
        const [num, den] = videoStream.r_frame_rate.split('/');
        if (den && den !== '0') {
            fps = (num / den).toFixed(3);
        }
    }

    return {
        codec: videoStream ? videoStream.codec_name : 'unknown',
        resolution: videoStream ? `${videoStream.width}x${videoStream.height}` : 'unknown',
        width: videoStream ? videoStream.width : 1920,
        height: videoStream ? videoStream.height : 1080,
        fps: fps,
        bitrate: data.format.bit_rate ? (data.format.bit_rate / 1000).toFixed(0) + ' kbps' : 'N/A',
        sizeMb: (data.format.size / (1024 * 1024)).toFixed(2) + ' MB'
    };
};

// Step 1: Upload and Analyze Original Video
app.post('/api/upload', upload.single('video'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No video uploaded' });
    }
    const inputPath = req.file.path;
    try {
        const info = await getVideoInfo(inputPath);
        res.json({ success: true, filePath: inputPath, info, originalName: req.file.originalname });
    } catch (error) {
        console.error("FFprobe error:", error);
        res.status(500).json({ error: 'Failed to read video details. Make sure the file is a valid video.' });
    }
});

// Step 2: Compress and Calculate Metrics
app.post('/api/compress', async (req, res) => {
    const { filePath, originalName, bitrateMode, crf, abr, preset, bFrames, keyint, aqMode } = req.body;
    
    if (!filePath || !fs.existsSync(filePath)) {
        return res.status(400).json({ error: 'Original file not found. Please upload again.' });
    }

    const baseName = path.parse(originalName || 'video').name.replace(/[^a-zA-Z0-9]/g, '_');
    const timestamp = Date.now();
    const outPath = `outputs/${baseName}_hevc_crf${crf}_${timestamp}.mp4`;

    try {
        // NEW ACADEMIC PIPELINE: MP4 -> Raw YUV -> x265 executable -> HEVC -> MP4
        const info = await getVideoInfo(filePath);
        const yuvPath = `outputs/${baseName}_raw_${timestamp}.yuv`;
        const hevcPath = `outputs/${baseName}_encoded_${timestamp}.hevc`;

        console.log("\n=============================================");
        console.log("--- STEP 1: Decoding MP4 to Raw YUV ---");
        await new Promise((resolve, reject) => {
            const proc = spawn('ffmpeg', ['-y', '-i', filePath, '-pix_fmt', 'yuv420p', yuvPath]);
            proc.on('close', code => code === 0 ? resolve() : reject(new Error('YUV Extraction failed')));
            proc.on('error', reject);
        });

        console.log("\n--- STEP 2: Encoding YUV to HEVC using standalone x265 ---");
        const x265Args = [
            '--input', yuvPath,
            '--input-res', `${info.width}x${info.height}`,
            '--fps', info.fps,
            '--preset', preset || 'medium',
            '--bframes', String(bFrames || 4),
            '--keyint', String(keyint || 250),
            '--aq-mode', String(aqMode || 2)
        ];

        if (bitrateMode === 'abr') {
            x265Args.push('--bitrate', String(abr || 2000));
        } else {
            x265Args.push('--crf', String(crf || 28));
        }

        x265Args.push('-o', hevcPath);
        
        // Use the exact path to the newly compiled x265 executable
        const x265ExePath = path.join(__dirname, 'x265_source', 'build_x265', 'x265.exe');
        console.log(`Executing: ${x265ExePath} ${x265Args.join(' ')}`);

        await new Promise((resolve, reject) => {
            const proc = spawn(x265ExePath, x265Args, { stdio: 'inherit' });
            proc.on('close', code => {
                if (code === 0) resolve();
                else reject(new Error(`x265 compression failed with code ${code}`));
            });
            proc.on('error', err => reject(new Error(`x265 executable not found at ${x265ExePath}.`)));
        });

        console.log("\n--- STEP 3: Muxing HEVC and Audio back to MP4 ---");
        await new Promise((resolve, reject) => {
            const proc = spawn('ffmpeg', [
                '-y',
                '-i', hevcPath,
                '-i', filePath, // Original file for audio
                '-c:v', 'copy',
                '-c:a', 'copy',
                '-tag:v', 'hvc1',
                '-map', '0:v:0', // Take video from HEVC file
                '-map', '1:a:0?', // Take audio from original (if it exists)
                outPath
            ]);
            proc.on('close', code => code === 0 ? resolve() : reject(new Error('Muxing failed')));
            proc.on('error', reject);
        });
        console.log("=============================================\n");

        // Clean up intermediate heavy YUV and raw HEVC files
        try { fs.unlinkSync(yuvPath); } catch (e) {}
        try { fs.unlinkSync(hevcPath); } catch (e) {}

        // 2. Get info of the compressed video
        const compInfo = await getVideoInfo(outPath);

        // 3. Calculate PSNR and SSIM reliably
        console.log("\nCalculating quality metrics (PSNR & SSIM)...");
        
        const getMetric = (metricName) => {
            return new Promise((resolve) => {
                // Ensure both videos are scaled/formatted identically before comparison to avoid errors
                const filtergraph = `[0:v]format=yuv420p[v0];[1:v]format=yuv420p[v1];[v0][v1]${metricName}`;
                const proc = spawn('ffmpeg', [
                    '-i', outPath,
                    '-i', filePath,
                    '-lavfi', filtergraph,
                    '-f', 'null',
                    '-'
                ]);
                
                let output = '';
                proc.stderr.on('data', data => output += data.toString());
                proc.on('close', () => resolve(output));
                proc.on('error', () => resolve('')); // Ignore errors to prevent crash
            });
        };

        const [ssimOutput, psnrOutput] = await Promise.all([
            getMetric('ssim'),
            getMetric('psnr')
        ]);

        let psnr = 'N/A', ssim = 'N/A';
        const ssimMatch = ssimOutput.match(/SSIM.*All:([0-9.]+)/);
        if (ssimMatch) ssim = ssimMatch[1];
        
        const psnrMatch = psnrOutput.match(/PSNR.*average:([0-9.]+)/);
        if (psnrMatch) psnr = psnrMatch[1];

        res.json({
            success: true,
            downloadUrl: `/${outPath}`,
            info: compInfo,
            metrics: { psnr, ssim }
        });

        // Cleanup original file
        try { fs.unlinkSync(filePath); } catch (e) {}

    } catch (error) {
        console.error("\nCompression error:", error);
        res.status(500).json({ error: 'Compression failed. Check terminal for details.' });
        try { fs.unlinkSync(filePath); } catch (e) {}
    }
});

app.listen(3000, () => {
    console.log('Server running on http://localhost:3000');
});