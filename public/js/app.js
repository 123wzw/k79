class VideoFilterApp {
    constructor() {
        this.video = document.getElementById('sourceVideo');
        this.canvas = document.getElementById('outputCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.filterSelect = document.getElementById('filterSelect');
        this.filterModeSelect = document.getElementById('filterModeSelect');
        this.modeSelect = document.getElementById('modeSelect');
        this.statusText = document.getElementById('statusText');
        this.fpsCounter = document.getElementById('fpsCounter');
        
        this.currentFilter = 'none';
        this.filterMode = 'static';
        this.processingMode = 'js';
        this.isPlaying = false;
        this.animationId = null;
        this.frameCount = 0;
        this.lastFpsUpdate = 0;
        this.wasmModule = null;
        this.worker = null;
        
        this.keyframes = [];
        this.selectedKeyframeId = null;
        
        this.filterOptions = [
            { value: 'none', label: '无滤镜' },
            { value: 'grayscale', label: '灰度' },
            { value: 'vintage', label: '复古' },
            { value: 'blur', label: '模糊' },
            { value: 'sepia', label: '深褐色' },
            { value: 'invert', label: '反色' },
            { value: 'sharpen', label: '锐化' }
        ];
        
        this.init();
    }
    
    async init() {
        this.setupEventListeners();
        await this.initWasm();
        this.initWorker();
    }
    
    setupEventListeners() {
        document.getElementById('videoUpload').addEventListener('change', (e) => this.handleVideoUpload(e));
        this.filterSelect.addEventListener('change', (e) => this.currentFilter = e.target.value);
        this.filterModeSelect.addEventListener('change', (e) => this.handleFilterModeChange(e));
        this.modeSelect.addEventListener('change', (e) => this.processingMode = e.target.value);
        document.getElementById('playBtn').addEventListener('click', () => this.play());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('exportBtn').addEventListener('click', () => this.exportVideo());
        document.getElementById('closeModal').addEventListener('click', () => {
            document.getElementById('exportModal').style.display = 'none';
        });
        
        document.getElementById('addKeyframeBtn').addEventListener('click', () => this.addKeyframe());
        document.getElementById('clearKeyframesBtn').addEventListener('click', () => this.clearKeyframes());
        
        document.getElementById('timelineTrack').addEventListener('click', (e) => this.handleTimelineClick(e));
        
        this.video.addEventListener('timeupdate', () => this.updateTimelinePlayhead());
    }
    
    handleFilterModeChange(e) {
        this.filterMode = e.target.value;
        const staticGroup = document.getElementById('staticFilterGroup');
        const keyframesPanel = document.getElementById('keyframesPanel');
        
        if (this.filterMode === 'keyframes') {
            staticGroup.style.display = 'none';
            keyframesPanel.style.display = 'block';
            this.renderTimeline();
        } else {
            staticGroup.style.display = 'flex';
            keyframesPanel.style.display = 'none';
        }
    }
    
    addKeyframe(time = null) {
        if (!this.video.duration) return;
        
        const keyframeTime = time !== null ? time : this.video.currentTime;
        
        const exists = this.keyframes.some(kf => Math.abs(kf.time - keyframeTime) < 0.1);
        if (exists) {
            alert('该时间点附近已有关键帧');
            return;
        }
        
        const keyframe = {
            id: Date.now(),
            time: keyframeTime,
            filter: this.keyframes.length === 0 ? 'none' : 'grayscale'
        };
        
        this.keyframes.push(keyframe);
        this.keyframes.sort((a, b) => a.time - b.time);
        
        if (this.keyframes.length === 1) {
            this.keyframes[0].time = 0;
        }
        
        this.selectedKeyframeId = keyframe.id;
        this.renderKeyframes();
        this.renderTimeline();
    }
    
    deleteKeyframe(id) {
        if (this.keyframes.length <= 1) {
            alert('至少保留一个关键帧');
            return;
        }
        
        this.keyframes = this.keyframes.filter(kf => kf.id !== id);
        if (this.selectedKeyframeId === id) {
            this.selectedKeyframeId = null;
        }
        this.renderKeyframes();
        this.renderTimeline();
    }
    
    updateKeyframeFilter(id, filter) {
        const keyframe = this.keyframes.find(kf => kf.id === id);
        if (keyframe) {
            keyframe.filter = filter;
        }
    }
    
    clearKeyframes() {
        if (confirm('确定要清空所有关键帧吗？')) {
            this.keyframes = [];
            this.selectedKeyframeId = null;
            this.addKeyframe(0);
        }
    }
    
    getFilterAtTime(time) {
        if (this.keyframes.length === 0) return { filter: 'none', blend: 0 };
        if (this.keyframes.length === 1) return { filter: this.keyframes[0].filter, blend: 0 };
        
        if (time <= this.keyframes[0].time) {
            return { filter: this.keyframes[0].filter, blend: 0 };
        }
        
        if (time >= this.keyframes[this.keyframes.length - 1].time) {
            return { filter: this.keyframes[this.keyframes.length - 1].filter, blend: 0 };
        }
        
        for (let i = 0; i < this.keyframes.length - 1; i++) {
            const kf1 = this.keyframes[i];
            const kf2 = this.keyframes[i + 1];
            
            if (time >= kf1.time && time <= kf2.time) {
                const duration = kf2.time - kf1.time;
                const progress = (time - kf1.time) / duration;
                const blend = this.easeInOutCubic(progress);
                
                return {
                    fromFilter: kf1.filter,
                    toFilter: kf2.filter,
                    blend: blend
                };
            }
        }
        
        return { filter: this.keyframes[0].filter, blend: 0 };
    }
    
    easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
    
    renderTimeline() {
        const duration = this.video.duration || 10;
        const track = document.getElementById('timelineTrack');
        const markers = document.getElementById('timelineMarkers');
        const scale = document.getElementById('timelineScale');
        const timeDisplay = document.getElementById('timelineTime');
        
        markers.innerHTML = '';
        scale.innerHTML = '';
        
        const interval = Math.ceil(duration / 10);
        for (let t = 0; t <= duration; t += interval) {
            const tick = document.createElement('span');
            tick.textContent = `${t.toFixed(1)}s`;
            scale.appendChild(tick);
        }
        
        this.keyframes.forEach(kf => {
            const marker = document.createElement('div');
            marker.className = 'keyframe-marker';
            if (kf.id === this.selectedKeyframeId) {
                marker.classList.add('active');
            }
            marker.style.left = `${(kf.time / duration) * 100}%`;
            marker.title = `${kf.time.toFixed(1)}s - ${this.getFilterLabel(kf.filter)}`;
            marker.addEventListener('click', (e) => {
                e.stopPropagation();
                this.selectedKeyframeId = kf.id;
                this.video.currentTime = kf.time;
                this.renderTimeline();
                this.renderKeyframes();
            });
            markers.appendChild(marker);
        });
        
        let playhead = document.querySelector('.playhead');
        if (!playhead) {
            playhead = document.createElement('div');
            playhead.className = 'playhead';
            track.appendChild(playhead);
        }
        
        timeDisplay.textContent = `${this.video.currentTime.toFixed(1)}s / ${duration.toFixed(1)}s`;
    }
    
    updateTimelinePlayhead() {
        const duration = this.video.duration || 1;
        const playhead = document.querySelector('.playhead');
        const progress = document.getElementById('timelineProgress');
        const timeDisplay = document.getElementById('timelineTime');
        
        if (playhead) {
            playhead.style.left = `${(this.video.currentTime / duration) * 100}%`;
        }
        if (progress) {
            progress.style.width = `${(this.video.currentTime / duration) * 100}%`;
        }
        if (timeDisplay && duration > 0) {
            timeDisplay.textContent = `${this.video.currentTime.toFixed(1)}s / ${duration.toFixed(1)}s`;
        }
    }
    
    handleTimelineClick(e) {
        const track = document.getElementById('timelineTrack');
        const rect = track.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const duration = this.video.duration || 1;
        const time = (x / rect.width) * duration;
        
        this.video.currentTime = Math.max(0, Math.min(duration, time));
    }
    
    getFilterLabel(value) {
        const option = this.filterOptions.find(o => o.value === value);
        return option ? option.label : value;
    }
    
    renderKeyframes() {
        const container = document.getElementById('keyframesList');
        
        if (this.keyframes.length === 0) {
            container.innerHTML = '<p class="empty-hint">点击「添加关键帧」按钮创建第一个关键帧</p>';
            return;
        }
        
        container.innerHTML = '';
        
        this.keyframes.forEach(kf => {
            const item = document.createElement('div');
            item.className = 'keyframe-item';
            if (kf.id === this.selectedKeyframeId) {
                item.classList.add('active');
            }
            
            item.innerHTML = `
                <div class="keyframe-item-header">
                    <span class="keyframe-time">⏱️ ${kf.time.toFixed(2)}s</span>
                    <div class="keyframe-actions">
                        <button class="keyframe-btn edit" data-id="${kf.id}">跳转到</button>
                        <button class="keyframe-btn delete" data-id="${kf.id}">删除</button>
                    </div>
                </div>
                <div class="keyframe-filter">
                    <label>滤镜:</label>
                    <select data-keyframe-id="${kf.id}">
                        ${this.filterOptions.map(opt => 
                            `<option value="${opt.value}" ${opt.value === kf.filter ? 'selected' : ''}>${opt.label}</option>`
                        ).join('')}
                    </select>
                </div>
            `;
            
            item.querySelector('select').addEventListener('change', (e) => {
                this.updateKeyframeFilter(kf.id, e.target.value);
                this.renderTimeline();
            });
            
            item.querySelector('.keyframe-btn.edit').addEventListener('click', () => {
                this.video.currentTime = kf.time;
                this.selectedKeyframeId = kf.id;
                this.renderTimeline();
                this.renderKeyframes();
            });
            
            item.querySelector('.keyframe-btn.delete').addEventListener('click', () => {
                this.deleteKeyframe(kf.id);
            });
            
            container.appendChild(item);
        });
    }
    
    async initWasm() {
        if (typeof FilterWasm !== 'undefined') {
            try {
                this.wasmModule = await FilterWasm();
                console.log('WebAssembly 模块加载成功');
            } catch (e) {
                console.warn('WebAssembly 加载失败，使用 JavaScript 模式:', e);
            }
        }
    }
    
    initWorker() {
        if (window.Worker) {
            this.worker = new Worker('js/worker.js');
            this.worker.onmessage = (e) => this.handleWorkerMessage(e);
        }
    }
    
    handleVideoUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        const url = URL.createObjectURL(file);
        this.video.src = url;
        
        document.getElementById('fileInfo').textContent = `已选择: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
        document.getElementById('videoContainer').style.display = 'block';
        
        this.video.onloadedmetadata = () => {
            this.canvas.width = this.video.videoWidth;
            this.canvas.height = this.video.videoHeight;
            
            this.keyframes = [];
            this.addKeyframe(0);
            
            this.processFrame();
            this.renderTimeline();
        };
    }
    
    play() {
        this.video.play();
        this.isPlaying = true;
        this.processLoop();
        this.updateStatus('播放中');
    }
    
    pause() {
        this.video.pause();
        this.isPlaying = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        this.updateStatus('已暂停');
    }
    
    processLoop() {
        if (!this.isPlaying) return;
        
        this.processFrame();
        this.frameCount++;
        
        const now = performance.now();
        if (now - this.lastFpsUpdate >= 1000) {
            this.fpsCounter.textContent = `FPS: ${this.frameCount}`;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
        }
        
        this.animationId = requestAnimationFrame(() => this.processLoop());
    }
    
    processFrame() {
        this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
        
        let filterInfo;
        if (this.filterMode === 'keyframes' && this.keyframes.length > 0) {
            filterInfo = this.getFilterAtTime(this.video.currentTime);
        } else {
            if (this.currentFilter === 'none') return;
            filterInfo = { filter: this.currentFilter, blend: 0 };
        }
        
        if (!filterInfo.fromFilter && !filterInfo.toFilter) {
            if (filterInfo.filter === 'none') return;
        }
        
        const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
        
        if (filterInfo.fromFilter && filterInfo.toFilter && filterInfo.blend > 0 && filterInfo.blend < 1) {
            this.applyBlendedFilter(imageData, filterInfo.fromFilter, filterInfo.toFilter, filterInfo.blend);
        } else {
            const filterToApply = filterInfo.toFilter || filterInfo.filter;
            if (filterToApply !== 'none') {
                if (this.processingMode === 'wasm' && this.wasmModule) {
                    this.applyFilterWasm(imageData, filterToApply);
                } else {
                    this.applyFilterJS(imageData, filterToApply);
                }
            }
        }
        
        this.ctx.putImageData(imageData, 0, 0);
    }
    
    applyBlendedFilter(imageData, fromFilter, toFilter, blend) {
        const originalData = new Uint8ClampedArray(imageData.data);
        const fromData = new Uint8ClampedArray(imageData.data);
        const toData = new Uint8ClampedArray(imageData.data);
        
        const tempImageDataFrom = { data: fromData, width: imageData.width, height: imageData.height };
        const tempImageDataTo = { data: toData, width: imageData.width, height: imageData.height };
        
        if (fromFilter !== 'none') {
            this.applyFilterJS(tempImageDataFrom, fromFilter);
        }
        
        if (toFilter !== 'none') {
            this.applyFilterJS(tempImageDataTo, toFilter);
        }
        
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
            if (fromFilter === 'none') {
                data[i] = originalData[i] * (1 - blend) + toData[i] * blend;
                data[i + 1] = originalData[i + 1] * (1 - blend) + toData[i + 1] * blend;
                data[i + 2] = originalData[i + 2] * (1 - blend) + toData[i + 2] * blend;
            } else if (toFilter === 'none') {
                data[i] = fromData[i] * (1 - blend) + originalData[i] * blend;
                data[i + 1] = fromData[i + 1] * (1 - blend) + originalData[i + 1] * blend;
                data[i + 2] = fromData[i + 2] * (1 - blend) + originalData[i + 2] * blend;
            } else {
                data[i] = fromData[i] * (1 - blend) + toData[i] * blend;
                data[i + 1] = fromData[i + 1] * (1 - blend) + toData[i + 1] * blend;
                data[i + 2] = fromData[i + 2] * (1 - blend) + toData[i + 2] * blend;
            }
        }
    }
    
    applyFilterJS(imageData, filterName) {
        const data = imageData.data;
        const width = imageData.width;
        const height = imageData.height;
        
        switch (filterName) {
            case 'grayscale':
                this.grayscaleJS(data);
                break;
            case 'vintage':
                this.vintageJS(data);
                break;
            case 'blur':
                this.blurJS(data, width, height);
                break;
            case 'sepia':
                this.sepiaJS(data);
                break;
            case 'invert':
                this.invertJS(data);
                break;
            case 'sharpen':
                this.sharpenJS(data, width, height);
                break;
        }
    }
    
    grayscaleJS(data) {
        for (let i = 0; i < data.length; i += 4) {
            const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            data[i] = data[i + 1] = data[i + 2] = gray;
        }
    }
    
    vintageJS(data) {
        for (let i = 0; i < data.length; i += 4) {
            data[i] = Math.min(255, data[i] * 1.1 + 20);
            data[i + 1] = Math.min(255, data[i + 1] * 0.9 + 10);
            data[i + 2] = Math.min(255, data[i + 2] * 0.7);
        }
    }
    
    blurJS(data, width, height) {
        const temp = new Uint8ClampedArray(data);
        const kernelSize = 5;
        const halfKernel = Math.floor(kernelSize / 2);
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let r = 0, g = 0, b = 0, count = 0;
                
                for (let ky = -halfKernel; ky <= halfKernel; ky++) {
                    for (let kx = -halfKernel; kx <= halfKernel; kx++) {
                        const px = x + kx;
                        const py = y + ky;
                        
                        if (px >= 0 && px < width && py >= 0 && py < height) {
                            const idx = (py * width + px) * 4;
                            r += temp[idx];
                            g += temp[idx + 1];
                            b += temp[idx + 2];
                            count++;
                        }
                    }
                }
                
                const idx = (y * width + x) * 4;
                data[idx] = r / count;
                data[idx + 1] = g / count;
                data[idx + 2] = b / count;
            }
        }
    }
    
    sepiaJS(data) {
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            data[i] = Math.min(255, 0.393 * r + 0.769 * g + 0.189 * b);
            data[i + 1] = Math.min(255, 0.349 * r + 0.686 * g + 0.168 * b);
            data[i + 2] = Math.min(255, 0.272 * r + 0.534 * g + 0.131 * b);
        }
    }
    
    invertJS(data) {
        for (let i = 0; i < data.length; i += 4) {
            data[i] = 255 - data[i];
            data[i + 1] = 255 - data[i + 1];
            data[i + 2] = 255 - data[i + 2];
        }
    }
    
    sharpenJS(data, width, height) {
        const temp = new Uint8ClampedArray(data);
        const kernel = [
            [0, -1, 0],
            [-1, 5, -1],
            [0, -1, 0]
        ];
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let r = 0, g = 0, b = 0;
                
                for (let ky = -1; ky <= 1; ky++) {
                    for (let kx = -1; kx <= 1; kx++) {
                        const px = x + kx;
                        const py = y + ky;
                        const idx = (py * width + px) * 4;
                        const k = kernel[ky + 1][kx + 1];
                        r += temp[idx] * k;
                        g += temp[idx + 1] * k;
                        b += temp[idx + 2] * k;
                    }
                }
                
                const idx = (y * width + x) * 4;
                data[idx] = Math.min(255, Math.max(0, r));
                data[idx + 1] = Math.min(255, Math.max(0, g));
                data[idx + 2] = Math.min(255, Math.max(0, b));
            }
        }
    }
    
    applyFilterWasm(imageData, filterName) {
        const data = imageData.data;
        const width = imageData.width;
        const height = imageData.height;
        const byteLength = data.length;
        
        const ptr = this.wasmModule._malloc(byteLength);
        this.wasmModule.HEAPU8.set(data, ptr);
        
        switch (filterName) {
            case 'grayscale':
                this.wasmModule._grayscale(ptr, width, height);
                break;
            case 'vintage':
                this.wasmModule._vintage(ptr, width, height);
                break;
            case 'blur':
                this.wasmModule._blur(ptr, width, height);
                break;
            case 'sepia':
                this.wasmModule._sepia(ptr, width, height);
                break;
            case 'invert':
                this.wasmModule._invert(ptr, width, height);
                break;
            case 'sharpen':
                this.wasmModule._sharpen(ptr, width, height);
                break;
        }
        
        data.set(this.wasmModule.HEAPU8.subarray(ptr, ptr + byteLength));
        this.wasmModule._free(ptr);
    }
    
    applyFilterWorker(imageData) {
        if (this.worker) {
            this.worker.postMessage({
                type: 'filter',
                filter: this.currentFilter,
                imageData: imageData
            });
        }
    }
    
    handleWorkerMessage(e) {
        if (e.data.type === 'filterResult') {
            this.ctx.putImageData(e.data.imageData, 0, 0);
        }
    }
    
    async exportVideo() {
        document.getElementById('exportModal').style.display = 'flex';
        document.getElementById('downloadLink').style.display = 'none';
        this.updateProgress(0);
        
        const fps = 30;
        const chunkSize = 30;
        const duration = this.video.duration;
        const totalFrames = Math.floor(duration * fps);
        const totalChunks = Math.ceil(totalFrames / chunkSize);
        
        this.pause();
        this.video.currentTime = 0;
        
        const sessionId = Date.now().toString();
        let imageData = null;
        
        try {
            for (let chunk = 0; chunk < totalChunks; chunk++) {
                const chunkFrames = [];
                const startFrame = chunk * chunkSize;
                const endFrame = Math.min(startFrame + chunkSize, totalFrames);
                
                for (let i = startFrame; i < endFrame; i++) {
                    this.video.currentTime = i / fps;
                    await new Promise(resolve => this.video.addEventListener('seeked', resolve, { once: true }));
                    
                    this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
                    
                    let filterInfo;
                    if (this.filterMode === 'keyframes' && this.keyframes.length > 0) {
                        filterInfo = this.getFilterAtTime(this.video.currentTime);
                    } else {
                        filterInfo = { filter: this.currentFilter, blend: 0 };
                    }
                    
                    const hasFilter = filterInfo.fromFilter || filterInfo.toFilter || filterInfo.filter !== 'none';
                    
                    if (hasFilter) {
                        imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
                        
                        if (filterInfo.fromFilter && filterInfo.toFilter && filterInfo.blend > 0 && filterInfo.blend < 1) {
                            this.applyBlendedFilter(imageData, filterInfo.fromFilter, filterInfo.toFilter, filterInfo.blend);
                        } else {
                            const filterToApply = filterInfo.toFilter || filterInfo.filter;
                            if (filterToApply !== 'none') {
                                this.applyFilterJS(imageData, filterToApply);
                            }
                        }
                        
                        this.ctx.putImageData(imageData, 0, 0);
                        imageData = null;
                    }
                    
                    const frameData = this.canvas.toDataURL('image/jpeg', 0.8);
                    chunkFrames.push(frameData);
                    
                    const overallProgress = ((i + 1) / totalFrames) * 80;
                    this.updateProgress(Math.floor(overallProgress));
                    
                    if (i % 10 === 0) {
                        await new Promise(resolve => setTimeout(resolve, 0));
                    }
                }
                
                const response = await fetch('/api/export/chunk', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        sessionId,
                        chunkIndex: chunk,
                        frames: chunkFrames,
                        fps,
                        totalChunks,
                        startFrame
                    })
                });
                
                const result = await response.json();
                if (!result.success) {
                    throw new Error(result.error || '分块上传失败');
                }
                
                for (let i = 0; i < chunkFrames.length; i++) {
                    chunkFrames[i] = null;
                }
                chunkFrames.length = 0;
                
                await new Promise(resolve => setTimeout(resolve, 50));
            }
            
            this.updateProgress(85);
            
            const finishResponse = await fetch('/api/export/finish', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionId, fps })
            });
            
            const finishResult = await finishResponse.json();
            
            if (finishResult.success) {
                document.getElementById('downloadBtn').href = finishResult.downloadUrl;
                document.getElementById('downloadLink').style.display = 'block';
            } else {
                throw new Error(finishResult.error || '视频合成失败');
            }
            
            this.updateProgress(100);
            
        } catch (error) {
            console.error('导出失败:', error);
            alert('导出失败: ' + error.message);
            
            try {
                await fetch('/api/export/cancel', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessionId })
                });
            } catch (e) {
                console.error('清理失败:', e);
            }
        } finally {
            imageData = null;
            if (window.gc) {
                try { window.gc(); } catch (e) {}
            }
        }
    }
    
    updateProgress(percent) {
        document.getElementById('progressFill').style.width = `${percent}%`;
        document.getElementById('progressText').textContent = `${percent}%`;
    }
    
    updateStatus(text) {
        this.statusText.textContent = text;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new VideoFilterApp();
});
