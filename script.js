let currentFilePath = null;
let currentFileName = null;

const uploadForm = document.getElementById('uploadForm');
const uploadBtn = document.getElementById('uploadBtn');
const crfValue = document.getElementById('crfValue');
const crfDisplay = document.getElementById('crfDisplay');
const compressBtn = document.getElementById('compressBtn');

const uploadPanel = document.getElementById('uploadPanel');
const detailsPanel = document.getElementById('detailsPanel');
const resultsPanel = document.getElementById('resultsPanel');
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingText = document.getElementById('loadingText');

crfValue.addEventListener('input', (e) => {
    crfDisplay.textContent = e.target.value;
});

document.getElementById('bitrateMode').addEventListener('change', (e) => {
    if (e.target.value === 'crf') {
        document.getElementById('crfGroup').style.display = 'block';
        document.getElementById('abrGroup').style.display = 'none';
    } else {
        document.getElementById('crfGroup').style.display = 'none';
        document.getElementById('abrGroup').style.display = 'block';
    }
});

const populateInfoGrid = (gridId, info) => {
    const grid = document.getElementById(gridId);
    grid.innerHTML = `
        <div class="info-item"><span class="info-label">File Size</span><span class="info-value">${info.sizeMb}</span></div>
        <div class="info-item"><span class="info-label">Resolution</span><span class="info-value">${info.resolution}</span></div>
        <div class="info-item"><span class="info-label">Video Codec</span><span class="info-value">${info.codec.toUpperCase()}</span></div>
        <div class="info-item"><span class="info-label">Bitrate</span><span class="info-value">${info.bitrate}</span></div>
    `;
};

const showLoading = (text) => {
    loadingText.textContent = text;
    loadingOverlay.style.display = 'block';
};
const hideLoading = () => {
    loadingOverlay.style.display = 'none';
};

// Handle Video Upload & Analysis
uploadBtn.addEventListener('click', async () => {
    const fileInput = document.getElementById('videoFile');
    if (!fileInput.files.length) {
        alert("Please select a video file first.");
        return;
    }

    showLoading("Analyzing Original Video Properties...");
    uploadBtn.disabled = true;

    const formData = new FormData();
    formData.append('video', fileInput.files[0]);

    try {
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json();
        
        if (!data.success) throw new Error(data.error);

        // Store file data for compression step
        currentFilePath = data.filePath;
        currentFileName = data.originalName;

        // Update UI

        // Update UI
        populateInfoGrid('originalInfoGrid', data.info);
        detailsPanel.style.display = 'block';
        resultsPanel.style.display = 'none';
        
    } catch (err) {
        alert("Error analyzing video: " + err.message);
    } finally {
        hideLoading();
        uploadBtn.disabled = false;
    }
});

// Handle Video Compression
compressBtn.addEventListener('click', async () => {
    if (!currentFilePath) return;

    showLoading("Compressing Video (HEVC) & Calculating PSNR/SSIM. This may take a while...");
    compressBtn.disabled = true;
    resultsPanel.style.display = 'none';

    try {
        const res = await fetch('/api/compress', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                filePath: currentFilePath,
                originalName: currentFileName,
                bitrateMode: document.getElementById('bitrateMode').value,
                crf: crfValue.value,
                abr: document.getElementById('abrValue').value,
                preset: document.getElementById('presetValue').value,
                bFrames: document.getElementById('bFramesValue').value,
                keyint: document.getElementById('keyintValue').value,
                aqMode: document.getElementById('aqModeValue').value
            })
        });
        const data = await res.json();

        if (!data.success) throw new Error(data.error);

        // Update UI with compressed details
        populateInfoGrid('compressedInfoGrid', data.info);
        
        // Update Metrics
        document.getElementById('psnrValue').textContent = data.metrics.psnr !== 'N/A' ? `${data.metrics.psnr} dB` : 'N/A';
        document.getElementById('ssimValue').textContent = data.metrics.ssim;
        
        // Update Download Link
        const downloadBtn = document.getElementById('downloadBtn');
        downloadBtn.href = data.downloadUrl;

        // Show results
        
        resultsPanel.style.display = 'block';
        
        // Scroll to results
        resultsPanel.scrollIntoView({ behavior: 'smooth' });
        
    } catch (err) {
        alert("Error compressing video: " + err.message);
    } finally {
        hideLoading();
        compressBtn.disabled = false;
    }
});