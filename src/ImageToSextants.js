export class ImageToSextants {
    // buffer is 1-channel raw image
    constructor(buffer, width) {
        this._buffer = buffer;
        this._widthPx = width;
        this._heightPx = buffer.length / width;
        
        if (!Number.isInteger(width))
            throw new Error('E9 ImageToSextants: width should be integer');
        if (!Number.isInteger(this._heightPx))
            throw new Error(`E11 ImageToSextants: bad width ${width} for buffer length ${buffer.length}`);
    }

    getSextants(col, row) {
        const xIdx = col * 2,
              yIdx = row * this._widthPx * 3,
              rootIndex = yIdx + xIdx;

        if (row >= this._heightPx / 3)
            throw new Error(`E20 ImageToSextants: bad col ${col} is more than image width allows`);
        if (col >= this._widthPx / 2)
            throw new Error(`E22 ImageToSextants: bad row ${row} is more than image height allows`);

        const result = [
            this._buffer[rootIndex],
            this._buffer[rootIndex + 1],
            this._buffer[rootIndex + this._widthPx],
            this._buffer[rootIndex + this._widthPx + 1],
            this._buffer[rootIndex + this._widthPx * 2],
            this._buffer[rootIndex + this._widthPx * 2 + 1]
        ];
        return result.map(p => p ?? 0);
    }

    getValueFromSextants(col, row) {
        const cells = this.getSextants(col, row);
        const isPixelOn = v => v > 127 ? 1 : 0;

        const val = isPixelOn(cells[0]) +
                    (isPixelOn(cells[1]) << 1) +
                    (isPixelOn(cells[2]) << 2) +
                    (isPixelOn(cells[3]) << 3) +
                    (isPixelOn(cells[4]) << 4) +
                    (isPixelOn(cells[5]) << 5);
        return val;
    }

    // response range is 0x20 to 0x3f and 0x60 to 0x7f
    getTeletextG2Char(col, row) {
        const value = this.getValueFromSextants(col, row);
        let result;
        if (value < 0x20)
            result = String.fromCharCode(value + 0x20)
        else
            result = String.fromCharCode(value + 0x40)

        return result;
    }

    get teletextG2Rows() {
        const rows = [];
        const numRows = Math.ceil(this._heightPx / 3);
        const numCols = Math.ceil(this._widthPx / 2);
        for (let r = 0; r < numRows; r++) {
            const cols = [];
            for (let c = 0; c < numCols; c++) {
                cols.push(this.getTeletextG2Char(c, r));
            }
            rows.push(cols.join(''));
        }
        return rows;
    }
}


export class TeletextBytes {

    constructor(numCols, array) {
        if (!Number.isInteger(numCols))
            throw new Error(`TeletextBytes numCols not integer: ${numCols}`);

        this._numCols = numCols;
        this._numRows = Math.floor(array.length / numCols);

        this._data = [...array].map(b => {
            if (b > 127) String.fromCharCode(0);
            else return String.fromCharCode(b)
        });
    }

    getRow(row) {
        const rowIndex = row * this._numCols;
        return this._data.slice(rowIndex, rowIndex + this._numCols);
    }

    get rows() {
        const rows = [];
        for (let r = 0; r < this._numRows; r++) {
            rows.push(this.getRow(r));
        }
        return rows;
    }
}
