const { spawn } = require('child_process');

async function test() {
    const args = [
        '-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x240:rate=30',
        '-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x240:rate=30',
        '-lavfi', '[0:v][1:v]psnr;[0:v][1:v]ssim',
        '-f', 'null', '-'
    ];

    const proc = spawn('ffmpeg', args);
    let out = '';
    proc.stderr.on('data', d => out += d.toString());
    proc.on('close', code => {
        console.log('Exit code:', code);
        console.log('Output length:', out.length);
        if (out.includes('PSNR')) console.log('Has PSNR');
        if (out.includes('SSIM')) console.log('Has SSIM');
        console.log(out.substring(out.length - 500));
    });
}
test();
