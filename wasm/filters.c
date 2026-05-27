#include <stdint.h>
#include <stdlib.h>
#include <math.h>
#include <emscripten/emscripten.h>

#define clamp(x, min, max) ((x) < (min) ? (min) : ((x) > (max) ? (max) : (x)))

EMSCRIPTEN_KEEPALIVE
void grayscale(uint8_t* data, int width, int height) {
    int size = width * height * 4;
    for (int i = 0; i < size; i += 4) {
        uint8_t r = data[i];
        uint8_t g = data[i + 1];
        uint8_t b = data[i + 2];
        uint8_t gray = (uint8_t)(0.299 * r + 0.587 * g + 0.114 * b);
        data[i] = gray;
        data[i + 1] = gray;
        data[i + 2] = gray;
    }
}

EMSCRIPTEN_KEEPALIVE
void vintage(uint8_t* data, int width, int height) {
    int size = width * height * 4;
    for (int i = 0; i < size; i += 4) {
        uint8_t r = data[i];
        uint8_t g = data[i + 1];
        uint8_t b = data[i + 2];
        
        uint8_t new_r = (uint8_t)clamp(r * 1.1 + 20, 0, 255);
        uint8_t new_g = (uint8_t)clamp(g * 0.9 + 10, 0, 255);
        uint8_t new_b = (uint8_t)clamp(b * 0.7, 0, 255);
        
        data[i] = new_r;
        data[i + 1] = new_g;
        data[i + 2] = new_b;
    }
}

EMSCRIPTEN_KEEPALIVE
void blur(uint8_t* data, int width, int height) {
    uint8_t* temp = (uint8_t*)malloc(width * height * 4);
    if (!temp) return;
    
    for (int i = 0; i < width * height * 4; i++) {
        temp[i] = data[i];
    }
    
    int kernelSize = 5;
    int halfKernel = kernelSize / 2;
    
    for (int y = 0; y < height; y++) {
        for (int x = 0; x < width; x++) {
            int r = 0, g = 0, b = 0, count = 0;
            
            for (int ky = -halfKernel; ky <= halfKernel; ky++) {
                for (int kx = -halfKernel; kx <= halfKernel; kx++) {
                    int px = x + kx;
                    int py = y + ky;
                    
                    if (px >= 0 && px < width && py >= 0 && py < height) {
                        int idx = (py * width + px) * 4;
                        r += temp[idx];
                        g += temp[idx + 1];
                        b += temp[idx + 2];
                        count++;
                    }
                }
            }
            
            int idx = (y * width + x) * 4;
            data[idx] = (uint8_t)(r / count);
            data[idx + 1] = (uint8_t)(g / count);
            data[idx + 2] = (uint8_t)(b / count);
        }
    }
    
    free(temp);
}

EMSCRIPTEN_KEEPALIVE
void sepia(uint8_t* data, int width, int height) {
    int size = width * height * 4;
    for (int i = 0; i < size; i += 4) {
        uint8_t r = data[i];
        uint8_t g = data[i + 1];
        uint8_t b = data[i + 2];
        
        uint8_t new_r = (uint8_t)clamp(0.393 * r + 0.769 * g + 0.189 * b, 0, 255);
        uint8_t new_g = (uint8_t)clamp(0.349 * r + 0.686 * g + 0.168 * b, 0, 255);
        uint8_t new_b = (uint8_t)clamp(0.272 * r + 0.534 * g + 0.131 * b, 0, 255);
        
        data[i] = new_r;
        data[i + 1] = new_g;
        data[i + 2] = new_b;
    }
}

EMSCRIPTEN_KEEPALIVE
void invert(uint8_t* data, int width, int height) {
    int size = width * height * 4;
    for (int i = 0; i < size; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
    }
}

EMSCRIPTEN_KEEPALIVE
void sharpen(uint8_t* data, int width, int height) {
    uint8_t* temp = (uint8_t*)malloc(width * height * 4);
    if (!temp) return;
    
    for (int i = 0; i < width * height * 4; i++) {
        temp[i] = data[i];
    }
    
    float kernel[3][3] = {
        {0, -1, 0},
        {-1, 5, -1},
        {0, -1, 0}
    };
    
    for (int y = 1; y < height - 1; y++) {
        for (int x = 1; x < width - 1; x++) {
            float r = 0, g = 0, b = 0;
            
            for (int ky = -1; ky <= 1; ky++) {
                for (int kx = -1; kx <= 1; kx++) {
                    int px = x + kx;
                    int py = y + ky;
                    int idx = (py * width + px) * 4;
                    float k = kernel[ky + 1][kx + 1];
                    r += temp[idx] * k;
                    g += temp[idx + 1] * k;
                    b += temp[idx + 2] * k;
                }
            }
            
            int idx = (y * width + x) * 4;
            data[idx] = (uint8_t)clamp(r, 0, 255);
            data[idx + 1] = (uint8_t)clamp(g, 0, 255);
            data[idx + 2] = (uint8_t)clamp(b, 0, 255);
        }
    }
    
    free(temp);
}
