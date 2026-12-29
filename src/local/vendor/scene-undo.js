/*!
 * JavaScript Undo Manager 1.0.0
 * Simple JavaScript undo/redo command manager supporting transactions with no dependencies.
 *
 * Copyright: Alexey Grinko, 2017
 * Git repository: https://github.com/agrinko/js-undo-manager.git
 *
 * @license MIT - https://opensource.org/licenses/MIT
 */
// Extracted command stack, ES module export. No transactions, globals or keyboard hooks.
// 1b1b8091d07d2e717f4c4f8f7f6d471b31a61dd8 · public/LICENSE-js-undo-manager.txt
export class JSUndoManager {
    constructor(limit = 30) {
        this.limit = limit;
        this.stack = [];
        this.sp = -1;
    }

    record(command) {
        if (command && typeof command.redo === "function" && typeof command.undo === "function") {
            this._record(command);
        } else if (typeof arguments[0] === "function" && typeof arguments[1] === "function") {
            this._record({
                redo: arguments[0],
                undo: arguments[1]
            });
        } else {
            throw new TypeError("JSUndoManager.record(): unexpected arguments");
        }

        return this;
    }

    _record(command) {
        this._rebase();

        this.stack.push(command);
        this.sp++;

        this._keepLimit();
    }

    //forget "future" commands if stack pointer is not at the end
    _rebase() {
        if (this.canRedo())
            this.stack.length = this.sp + 1;
    }

    //sustain limited size of stack; cut extra commands starting with the latest ones
    _keepLimit() {
        if (this.stack.length <= this.limit)
            return;

        let exceedsBy = this.stack.length - this.limit;


        if (exceedsBy === 1)
            this.stack.shift(); //this is the most common case, so using "shift" will increase performance a bit
        else
            this.stack.splice(0, exceedsBy);

        this.sp -= exceedsBy; //normalize stack pointer for the new stack length
    }

    /**
     * Undo previous command if possible
     * @returns {JSUndoManager}
     */
    undo() {
        if (!this.canUndo())
            return this;

        let command = this.stack[this.sp];


        this.sp--;
        command.undo();

        return this;
    }

    /**
     * Check whether undoing previous command is possible
     * @returns {boolean}
     */
    canUndo() {
        return this.sp >= 0;
    }

    /**
     * Redo the command which was previously undone
     * @returns {JSUndoManager}
     */
    redo() {
        if (!this.canRedo())
            return this;

        let command = this.stack[this.sp + 1]; //execute next command after stack pointer


        this.sp++;
        command.redo();

        return this;
    }

    /**
     * Check whether redoing command is possible
     * @returns {boolean}
     */
    canRedo() {
        return this.sp < this.stack.length - 1; //if stack pointer is not at the end
    }

}
