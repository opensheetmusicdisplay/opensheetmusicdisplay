import Vex from "vexflow";
import VF = Vex.Flow;

/** Helpers to scale VexFlow objects with their staff (Staff.Scale). */
export class VexFlowStaffScale {
    /** Creates a group of clef and key changes before a note, its padding scaled with the staff. */
    public static createNoteSubGroup(instructions: VF.Note[], scale: number): VF.NoteSubGroup {
        const subGroup: VF.NoteSubGroup = new VF.NoteSubGroup(instructions);
        (subGroup as any).setStaffScale(scale);
        return subGroup;
    }

    /** Multiplies the numeric render options with the given keys. */
    public static scaleRenderOptions(options: any, keys: string[], scale: number): void {
        if (scale === 1) {
            return;
        }
        for (const key of keys) {
            if (typeof options[key] === "number") {
                options[key] *= scale;
            }
        }
    }

    /**
     * The px to move a centred whole rest left on a scaled staff. VexFlow adds half the glyph width, which grows with the
     * scale: this cancels the growth, not WholeRestXShiftVexflow. Exactly 0 at scale 1.
     * @param vfNote the rest (a VF.StaveNote)
     */
    public static centredRestScaleShift(vfNote: any): number {
        const scale: number = vfNote.getStaffScale();
        return (scale - 1) * vfNote.getGlyphWidth() / scale / 2;
    }

    /** Resizes a clef glyph and refreshes its metrics. */
    public static scaleClefGlyph(clef: any, scale: number): void {
        clef.glyph.setPoint(clef.clef.point * scale);
        clef.glyph.reset();
    }
}
