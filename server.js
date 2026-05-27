const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use(express.static('public'));
app.use('/exports', express.static('uploads'));

const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/api/export/chunk', async (req, res) => {
    try {
        const { sessionId, chunkIndex, frames, startFrame } = req.body;
        
        if (!sessionId || frames === undefined) {
            return res.status(400).json({ success: false, error: '缺少必要参数' });
        }
        
        const sessionDir = path.join(UPLOAD_DIR, sessionId);
        if (!fs.existsSync(sessionDir)) {
            fs.mkdirSync(sessionDir, { recursive: true });
        }
        
        console.log(`[${sessionId}] 接收分块 ${chunkIndex}, ${frames.length} 帧, 起始帧: ${startFrame}`);
        
        for (let i = 0; i < frames.length; i++) {
            const frameData = frames[i];
            const base64Data = frameData.replace(/^data:image\/jpeg;base64,/, '');
            const frameNum = startFrame + i;
            const fileName = `frame_${frameNum.toString().padStart(6, '0')}.jpg`;
            const filePath = path.join(sessionDir, fileName);
            
            fs.writeFileSync(filePath, base64Data, 'base64');
        }
        
        frames.length = 0;
        
        res.json({ success: true });
        
    } catch (error) {
        console.error('分块上传错误:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/export/finish', async (req, res) => {
    try {
        const { sessionId, fps = 30 } = req.body;
        
        if (!sessionId) {
            return res.status(400).json({ success: false, error: '缺少 sessionId' });
        }
        
        const sessionDir = path.join(UPLOAD_DIR, sessionId);
        if (!fs.existsSync(sessionDir)) {
            return res.status(400).json({ success: false, error: '会话不存在' });
        }
        
        const frameFiles = fs.readdirSync(sessionDir)
            .filter(f => f.startsWith('frame_') && f.endsWith('.jpg'))
            .sort();
        
        if (frameFiles.length === 0) {
            return res.status(400).json({ success: false, error: '没有帧数据' });
        }
        
        console.log(`[${sessionId}] 开始合成视频, 共 ${frameFiles.length} 帧...`);
        
        const outputFile = path.join(UPLOAD_DIR, `${sessionId}.mp4`);
        const ffmpegCmd = `ffmpeg -framerate ${fps} -i "${sessionDir}/frame_%06d.jpg" -c:v libx264 -pix_fmt yuv420p "${outputFile}" -y`;
        
        exec(ffmpegCmd, { maxBuffer: 1024 * 1024 * 500 }, (error, stdout, stderr) => {
            if (error) {
                console.error('FFmpeg 错误:', error);
                fs.rmSync(sessionDir, { recursive: true, force: true });
                return res.status(500).json({ success: false, error: '视频合成失败: ' + error.message });
            }
            
            console.log(`[${sessionId}] 视频合成完成: ${outputFile}`);
            
            fs.rmSync(sessionDir, { recursive: true, force: true });
            
            res.json({
                success: true,
                downloadUrl: `/exports/${sessionId}.mp4`
            });
        });
        
    } catch (error) {
        console.error('完成导出错误:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/export/cancel', async (req, res) => {
    try {
        const { sessionId } = req.body;
        
        if (sessionId) {
            const sessionDir = path.join(UPLOAD_DIR, sessionId);
            if (fs.existsSync(sessionDir)) {
                fs.rmSync(sessionDir, { recursive: true, force: true });
                console.log(`[${sessionId}] 已取消导出，清理临时文件`);
            }
        }
        
        res.json({ success: true });
    } catch (error) {
        console.error('取消导出错误:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/export', async (req, res) => {
    try {
        const { frames, fps = 30 } = req.body;
        
        if (!frames || frames.length === 0) {
            return res.status(400).json({ success: false, error: '没有帧数据' });
        }
        
        const sessionId = Date.now().toString();
        const sessionDir = path.join(UPLOAD_DIR, sessionId);
        fs.mkdirSync(sessionDir, { recursive: true });
        
        console.log(`[${sessionId}] 开始处理 ${frames.length} 帧...`);
        
        for (let i = 0; i < frames.length; i++) {
            const frameData = frames[i];
            const base64Data = frameData.replace(/^data:image\/jpeg;base64,/, '');
            const fileName = `frame_${i.toString().padStart(6, '0')}.jpg`;
            const filePath = path.join(sessionDir, fileName);
            
            fs.writeFileSync(filePath, base64Data, 'base64');
        }
        
        frames.length = 0;
        
        console.log(`[${sessionId}] 帧保存完成，开始合成视频...`);
        
        const outputFile = path.join(UPLOAD_DIR, `${sessionId}.mp4`);
        const ffmpegCmd = `ffmpeg -framerate ${fps} -i "${sessionDir}/frame_%06d.jpg" -c:v libx264 -pix_fmt yuv420p "${outputFile}" -y`;
        
        exec(ffmpegCmd, { maxBuffer: 1024 * 1024 * 500 }, (error, stdout, stderr) => {
            if (error) {
                console.error('FFmpeg 错误:', error);
                fs.rmSync(sessionDir, { recursive: true, force: true });
                return res.status(500).json({ success: false, error: '视频合成失败' });
            }
            
            console.log(`[${sessionId}] 视频合成完成: ${outputFile}`);
            
            fs.rmSync(sessionDir, { recursive: true, force: true });
            
            res.json({
                success: true,
                downloadUrl: `/exports/${sessionId}.mp4`
            });
        });
        
    } catch (error) {
        console.error('导出错误:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/download/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join(UPLOAD_DIR, filename);
    
    if (fs.existsSync(filePath)) {
        res.download(filePath, 'filtered_video.mp4', (err) => {
            if (err) {
                console.error('下载错误:', err);
            }
            setTimeout(() => {
                fs.unlink(filePath, () => {});
            }, 60000);
        });
    } else {
        res.status(404).json({ success: false, error: '文件不存在' });
    }
});

function cleanupOldFiles() {
    const now = Date.now();
    const MAX_AGE = 2 * 60 * 60 * 1000;
    
    try {
        if (fs.existsSync(UPLOAD_DIR)) {
            const files = fs.readdirSync(UPLOAD_DIR);
            files.forEach(file => {
                const filePath = path.join(UPLOAD_DIR, file);
                const stat = fs.statSync(filePath);
                const age = now - stat.mtimeMs;
                
                if (age > MAX_AGE) {
                    try {
                        if (stat.isDirectory()) {
                            fs.rmSync(filePath, { recursive: true, force: true });
                            console.log(`清理过期目录: ${file}`);
                        } else if (file.endsWith('.mp4')) {
                            fs.unlinkSync(filePath);
                            console.log(`清理过期文件: ${file}`);
                        }
                    } catch (e) {
                        console.error(`清理失败 ${file}:`, e.message);
                    }
                }
            });
        }
    } catch (e) {
        console.error('清理任务错误:', e.message);
    }
}

setInterval(cleanupOldFiles, 30 * 60 * 1000);

app.listen(PORT, () => {
    console.log(`\n🚀 服务器启动成功!`);
    console.log(`📡 访问地址: http://localhost:${PORT}`);
    console.log(`\n📋 功能说明:`);
    console.log(`   - 支持 JavaScript 和 WebAssembly 两种处理模式`);
    console.log(`   - 支持灰度、复古、模糊、深褐色、反色、锐化等滤镜`);
    console.log(`   - 支持导出处理后的视频`);
    console.log(`   - ✅ 已优化：长视频分块上传，避免内存溢出`);
    console.log(`\n⚠️  注意:`);
    console.log(`   - 导出视频功能需要系统安装 FFmpeg`);
    console.log(`   - WebAssembly 模式需要先编译 wasm/filters.c`);
    console.log();
});
