self.onmessage = function(e) {
    if (e.data.type === 'filter') {
        const imageData = e.data.imageData;
        const filter = e.data.filter;
        
        applyFilter(imageData, filter);
        
        self.postMessage({
            type: 'filterResult',
            imageData: imageData
        });
    }
};

function applyFilter(imageData, filter) {
    const data = imageData.data;
    const width = imageData.width;
    const height = imageData.height;
    
    switch (filter) {
        case 'grayscale':
            grayscale(data);
            break;
        case 'vintage':
            vintage(data);
            break;
        case 'blur':
            blur(data, width, height);
            break;
        case 'sepia':
            sepia(data);
            break;
        case 'invert':
            invert(data);
            break;
        case 'sharpen':
            sharpen(data, width, height);
            break;
    }
}

function grayscale(data) {
    for (let i = 0; i < data.length; i += 4) {
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        data[i] = data[i + 1] = data[i + 2] = gray;
    }
}

function vintage(data) {
    for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, data[i] * 1.1 + 20);
        data[i + 1] = Math.min(255, data[i + 1] * 0.9 + 10);
        data[i + 2] = Math.min(255, data[i + 2] * 0.7);
    }
}

function blur(data, width, height) {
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

function sepia(data) {
    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        data[i] = Math.min(255, 0.393 * r + 0.769 * g + 0.189 * b);
        data[i + 1] = Math.min(255, 0.349 * r + 0.686 * g + 0.168 * b);
        data[i + 2] = Math.min(255, 0.272 * r + 0.534 * g + 0.131 * b);
    }
}

function invert(data) {
    for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
    }
}

function sharpen(data, width, height) {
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
