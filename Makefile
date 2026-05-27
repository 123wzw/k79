EMCC = emcc
CFLAGS = -O3 -s WASM=1 -s EXPORTED_FUNCTIONS='["_grayscale", "_vintage", "_blur", "_sepia", "_invert", "_sharpen", "_malloc", "_free"]' -s EXPORTED_RUNTIME_METHODS='["ccall", "cwrap", "getValue", "setValue", "writeArrayToMemory", "getMemory"]' -s ALLOW_MEMORY_GROWTH=1 -s MODULARIZE=1 -s EXPORT_NAME='FilterWasm'

WASM_DIR = wasm
PUBLIC_DIR = public

SRC = $(WASM_DIR)/filters.c
TARGET = $(PUBLIC_DIR)/js/filters.js

.PHONY: all clean

all: $(TARGET)

$(TARGET): $(SRC)
	$(EMCC) $(CFLAGS) -o $(TARGET) $(SRC)

clean:
	rm -f $(TARGET) $(PUBLIC_DIR)/js/filters.wasm
