# HEVC Compression Analyzer

A comprehensive Node.js web application designed to analyze video properties, compress videos using a custom standalone x265 executable (HEVC/H.265), and accurately evaluate the output quality using objective metrics like PSNR (Peak Signal-to-Noise Ratio) and SSIM (Structural Similarity Index Measure).

## 🚀 Features

- **Video Analysis**: Upload any video to automatically extract and display details like resolution, codec, framerate, bitrate, and file size using FFprobe.
- **Advanced HEVC Compression**: Compress videos into the highly efficient HEVC format via a standalone `x265` engine.
- **Customizable Tuning Parameters**: Fine-tune the encoding process with settings for:
  - Preset (Ultrafast to Veryslow)
  - Bitrate Mode: Constant Rate Factor (CRF) or Average Bitrate (ABR)
  - B-Frames (0-16)
  - Key Frame Interval / GOP (Group of Pictures) size
  - Adaptive Quantization (AQ) Mode
- **Objective Quality Metrics**: Automatically calculates PSNR and SSIM between the original source and the compressed output to evaluate visual quality degradation.
- **Downloadable Output**: Directly download your newly optimized HEVC-encoded video file.

## 🛠️ Prerequisites

Before you begin, ensure you have the following installed on your system:

- **Node.js**: v14.x or higher is recommended.
- **FFmpeg**: Must be installed and added to your system's `PATH`. The application relies on `ffmpeg` for video decoding/muxing and `ffprobe` for stream analysis.
- **Windows OS**: The current setup uses a pre-compiled Windows executable for x265 located at `x265_source/build_x265/x265.exe`.

## 📦 Installation

1. Clone this repository or navigate to the project directory.
2. Install the necessary Node.js dependencies:
   ```bash
   npm install
   ```
   *(This will install `express` and `multer`)*
3. Verify that FFmpeg is installed by running `ffmpeg -version` in your terminal.

## 💻 Usage

1. Start the application server:
   ```bash
   npm start
   ```
2. Open your web browser and navigate to: **`http://localhost:3000`**
3. Follow the 3-step pipeline on the web interface:
   - **Step 1: Upload Video:** Select your source video file to begin analysis.
   - **Step 2: Configure Settings:** Review the original video properties and adjust the advanced x265 compression parameters according to your needs. Once configured, click "Start Custom HEVC Compression".
   - **Step 3: Review Results:** Examine the compressed video's size, bitrate, and objective quality metrics (PSNR & SSIM). Download your newly encoded video.

## ⚙️ Architecture Flow (Academic Pipeline)

This project follows a strict processing pipeline to ensure accurate encoding and metric calculation:
1. **Extraction**: MP4/Source Video ➔ Raw YUV format (via FFmpeg)
2. **Encoding**: Raw YUV ➔ HEVC bitstream (via the standalone x265 executable)
3. **Muxing**: HEVC bitstream + Original Audio ➔ Final MP4 container (via FFmpeg)
4. **Evaluation**: Final MP4 vs Original MP4 ➔ PSNR & SSIM calculations (via FFmpeg filters)

## 📁 Project Structure

- `server.js` - Express backend handling file uploads, running FFmpeg commands, executing x265, and serving the frontend.
- `index.html` - The main frontend interface.
- `styles.css` - Custom styling for the web interface.
- `script.js` - Client-side logic for handling UI transitions, form submissions, and data presentation.
- `outputs/` - Directory where intermediate files (YUV, HEVC) and final compressed videos are temporarily stored.
- `uploads/` - Directory for storing initially uploaded video files.
- `x265_source/` - Contains the custom standalone `x265.exe` binary used for HEVC encoding.
