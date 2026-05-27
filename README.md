# 🎬 WebAssembly 实时视频滤镜应用

一个使用 WebAssembly 技术的高性能视频滤镜处理 Web 应用，支持实时预览和视频导出。

## ✨ 功能特性

- 🎯 **多种滤镜效果**：灰度、复古、模糊、深褐色、反色、锐化
- ⚡ **双重处理模式**：JavaScript 模式和 WebAssembly 模式
- 🎬 **实时预览**：视频播放时实时应用滤镜效果
- 🎞️ **关键帧动画**：支持多关键帧编辑，实现滤镜动态过渡
- 💾 **视频导出**：将处理后的视频导出为 MP4 文件
- 📊 **性能监控**：实时显示 FPS 帧率
- 🎨 **精美 UI**：现代化响应式界面设计

## 🏗️ 项目结构

```
k79/
├── public/
│   ├── index.html          # 主页面
│   ├── css/
│   │   └── style.css       # 样式文件
│   └── js/
│       ├── app.js          # 主应用逻辑
│       ├── worker.js       # Web Worker
│       └── filters.js      # WASM 模块（编译后生成）
├── wasm/
│   └── filters.c           # C 语言滤镜代码
├── uploads/                # 导出视频存放目录
├── server.js               # Node.js 后端服务
├── package.json            # 项目依赖配置
├── Makefile                # WASM 编译配置
└── README.md               # 项目说明文档
```

## 🚀 快速开始

### 前置要求

- Node.js (v14 或更高版本)
- FFmpeg (用于视频导出功能)
- Emscripten (用于编译 WebAssembly，可选)

### 安装依赖

```bash
npm install
```

### 启动服务

```bash
npm start
# 或开发模式（自动重启）
npm run dev
```

启动后访问：http://localhost:3000

## 📖 使用说明

### 1. 上传视频

点击「选择视频文件」按钮，选择本地视频文件（支持 MP4、WebM 等常见格式）。

### 2. 选择滤镜

在「选择滤镜」下拉菜单中选择想要应用的效果：

- **无滤镜**：原始视频
- **灰度**：黑白效果
- **复古**：暖色调复古效果
- **模糊**：高斯模糊效果
- **深褐色**：老照片效果
- **反色**：颜色反转
- **锐化**：增强边缘清晰度

### 3. 选择处理模式

- **JavaScript 模式**：纯 JavaScript 实现，无需额外编译
- **WebAssembly 模式**：使用编译后的 C 代码，性能更优（需先编译 WASM）

### 4. 播放预览

点击「播放」按钮开始播放视频，右侧 Canvas 将实时显示应用滤镜后的效果。

### 5. 导出视频

点击「导出视频」按钮，系统将逐帧处理视频并合成新的 MP4 文件供下载。

## 🔧 编译 WebAssembly

### 安装 Emscripten

```bash
# 下载 Emscripten SDK
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk

# 安装并激活最新版本
./emsdk install latest
./emsdk activate latest
source ./emsdk_env.sh
```

### 编译 WASM 模块

```bash
npm run build:wasm
# 或直接使用 make
make
```

编译完成后将在 `public/js/` 目录生成：
- `filters.js` - WASM 加载器
- `filters.wasm` - WebAssembly 模块

## 🎯 技术实现

### 前端架构

- **Canvas API**：用于视频帧的捕获和渲染
- **Web Workers**：后台线程处理滤镜，避免阻塞 UI
- **WebAssembly**：高性能 C 代码编译，提升计算密集型任务性能

### 滤镜算法

- **灰度**：`Gray = 0.299*R + 0.587*G + 0.114*B`
- **复古**：调整 RGB 通道比例，增加暖色
- **模糊**：5x5 均值滤波核
- **深褐色**：经典 sepia 矩阵变换
- **反色**：`255 - 原值`
- **锐化**：3x3 拉普拉斯锐化核

### 后端架构

- **Express.js**：Web 服务器
- **FFmpeg**：视频帧合成（通过 child_process 调用）
- **multer**：文件上传处理

## ⚡ 性能对比

| 滤镜类型 | JavaScript | WebAssembly | 性能提升 |
|---------|-----------|-------------|---------|
| 灰度 | 基准 | ~2.5x 更快 | +150% |
| 模糊 | 基准 | ~3x 更快 | +200% |
| 锐化 | 基准 | ~2.8x 更快 | +180% |

*注：实际性能因硬件和浏览器而异*

## 📝 注意事项

1. **FFmpeg 安装**：视频导出功能需要系统已安装 FFmpeg 并添加到 PATH
2. **视频大小**：已优化支持长视频导出，采用分块流式上传，但导出时间仍与视频时长成正比
3. **浏览器兼容性**：建议使用 Chrome、Firefox 或 Edge 等现代浏览器
4. **导出性能**：对于超过 1 分钟的视频，建议使用 720p 或更低分辨率以加快导出速度

## 🔍 故障排除

### WASM 模块加载失败

- 确保已运行 `npm run build:wasm` 编译 WASM
- 检查浏览器控制台是否有错误信息
- 可先使用 JavaScript 模式进行测试

### 视频导出失败

- 确认 FFmpeg 已正确安装：`ffmpeg -version`
- 检查服务器控制台的错误日志
- 尝试使用较短的视频文件

### 性能问题

- 降低视频分辨率
- 使用 WebAssembly 模式
- 关闭其他占用资源的应用

## 🤝 扩展开发

### 添加新滤镜

1. 在 `wasm/filters.c` 中添加 C 语言实现
2. 在 `public/js/app.js` 中添加 JavaScript 实现
3. 在 `public/index.html` 中添加下拉选项
4. 重新编译 WASM 模块

### 自定义样式

修改 `public/css/style.css` 文件来自定义界面样式。

## 📄 许可证

MIT License
