import Vex from "vexflow";
import VF = Vex.Flow;
import {SourceMeasure} from "../../VoiceData/SourceMeasure";
import {Staff} from "../../VoiceData/Staff";
import {StaffLine} from "../StaffLine";
import {Beam} from "../../VoiceData/Beam";
import {GraphicalNote} from "../GraphicalNote";
import {GraphicalStaffEntry} from "../GraphicalStaffEntry";
import {Tuplet} from "../../VoiceData/Tuplet";
import {GraphicalVoiceEntry} from "../GraphicalVoiceEntry";
import {Voice} from "../../VoiceData/Voice";
import {VexFlowMeasure} from "./VexFlowMeasure";
import { BoundingBox } from "../BoundingBox";
import {unitInPixels} from "./VexFlowMusicSheetDrawer";

// type StemmableNote = VF.StemmableNote;

/** A GraphicalMeasure drawing a multiple-rest measure in Vexflow.
 *  Mostly copied from VexFlowMeasure.
 *  Even though most of those functions aren't needed, apparently you can't remove the layoutStaffEntry function.
 */
export class VexFlowMultiRestMeasure extends VexFlowMeasure {
    public multiRestElement: any; // VexFlow: Element
    public multiRestElementSVG: SVGGElement;

    constructor(staff: Staff, sourceMeasure: SourceMeasure = undefined, staffLine: StaffLine = undefined) {
        super(staff, sourceMeasure, staffLine);
        this.minimumStaffEntriesWidth = -1;

        /*
         * There is no case in which `staffLine === undefined && sourceMeasure === undefined` holds.
         * Hence, it is not necessary to specify an `else` case.
         * One can verify this through a usage search for this constructor.
         */
        if (staffLine) {
            this.rules = staffLine.ParentMusicSystem.rules;
        } else if (sourceMeasure) {
            this.rules = sourceMeasure.Rules;
        }

        this.resetLayout();

        // padding_right doesn't work well for clefs at measure end. this.endInstructionsWidth is also not yet set correctly here.
        // const padding_right: number = this.rules.MultipleRestMeasureElementPaddingRight * 10;
        // padding is instead included in Vexflow in multimeasurerest.js:draw() (via VexFlowPatch), to not get too close to end repeat barline
        // Also, we probably don't yet know whether we have an end measure clef here.
        // see e.g. test/data/test_multiple_rest_measures_repeat_3_measures.musicxml, issue #1329

        this.multiRestElement = new VF.MultiMeasureRest(sourceMeasure.multipleRestMeasures, {
            // padding_right: padding_right, // this overwrites any padding/endX calculations in Vexflow. doesn't work well for end clefs
            // number_line: 3
        });
        const scale: number = this.getStaffScale(this.rules);
        if (scale !== 1) {
            // scale the number, the rest's height and the symbol. The serifs' thickness is a line thickness and stays.
            const renderOptions: any = (this.multiRestElement as any).render_options;
            renderOptions.number_glyph_point *= scale;
            renderOptions.spacing_between_lines_px = unitInPixels * scale; // like the stave's
            renderOptions.semibrave_rest_glyph_scale *= scale;
        }
    }

    /**
     * Draw this measure on a VexFlow CanvasContext
     * @param ctx
     */
    public draw(ctx: Vex.IRenderContext): void {
        const measureNode: SVGGElement = ctx.openGroup() as SVGGElement;
        if (measureNode) {
            measureNode.classList?.add("vf-measure");
            measureNode.classList?.add("osmd-multi");
            measureNode.id = this.getSVGGElementId();
        }
        this.svgGElement = measureNode; // undefined with the canvas backend

        // Draw stave lines
        this.stave.setContext(ctx).draw();

        this.multiRestElementSVG = ctx.openGroup("multirest") as SVGGElement;
        this.multiRestElement.setStave(this.stave);
        this.multiRestElement.setContext(ctx);
        this.multiRestElement.draw();
        ctx.closeGroup();

        ctx.closeGroup();

        // Draw vertical lines
        for (const connector of this.connectors) {
            ctx.openGroup("connector"); // like VexFlowMeasure.draw()
            connector.setContext(ctx).draw();
            ctx.closeGroup();
        }
    }

    public format(): void {
        // like most of the following methods, generally not necessary / can be simplified for MultiRestMeasure.
        // but making a sensible bounding box for the StaffEntry / VoiceEntry / GraphicalNote helps click detection: (see #506)
        for (const staffEntry of this.staffEntries) {
            // place virtual position in middle
            const measureWidthExInstructions: number = this.PositionAndShape.Size.width - this.beginInstructionsWidth;
            staffEntry.PositionAndShape.RelativePosition.x = this.PositionAndShape.Size.width / 2 + this.beginInstructionsWidth / 3;
            staffEntry.PositionAndShape.RelativePosition.y = 0; // alternative: 1 or this.PositionAndShape.Size.height / 2;
            //   but seems like most staffentries are anchored to top line
            // BorderLeft etc will be set by child elements -> note (also for VoiceEntry)
            const noteBbox: BoundingBox = staffEntry.graphicalVoiceEntries[0]?.notes[0]?.PositionAndShape;
            noteBbox.BorderLeft = -measureWidthExInstructions / 3;
            noteBbox.BorderRight = measureWidthExInstructions / 3;
            // TODO somehow this doesn't move the upper edge of the rectangle downwards as it does for non-multirest entries
            noteBbox.BorderTop = 1 * this.getStaffScale(this.rules);
            noteBbox.BorderBottom = 3 * this.getStaffScale(this.rules);
            staffEntry.PositionAndShape.calculateBoundingBox();
        }
    }

    /**
     * Returns all the voices that are present in this measure
     */
    public getVoicesWithinMeasure(): Voice[] {
        return []; // we should still return a list here, not undefined, i guess.
    }

    /**
     * Returns all the graphicalVoiceEntries of a given Voice.
     * @param voice the voice for which the graphicalVoiceEntries shall be returned.
     */
    public getGraphicalVoiceEntriesPerVoice(voice: Voice): GraphicalVoiceEntry[] {
        return [];
    }

    /**
     * Finds the gaps between the existing notes within a measure.
     * Problem here is, that the graphicalVoiceEntry does not exist yet and
     * that Tied notes are not present in the normal voiceEntries.
     * To handle this, calculation with absolute timestamps is needed.
     * And the graphical notes have to be analysed directly (and not the voiceEntries, as it actually should be -> needs refactoring)
     * @param voice the voice for which the ghost notes shall be searched.
     */
    protected getRestFilledVexFlowStaveNotesPerVoice(voice: Voice): GraphicalVoiceEntry[] {
        return [];
    }

    /**
     * Add a note to a beam
     * @param graphicalNote
     * @param beam
     */
    public handleBeam(graphicalNote: GraphicalNote, beam: Beam): void {
        return;
    }

    public handleTuplet(graphicalNote: GraphicalNote, tuplet: Tuplet): void {
        return;
    }

    /**
     * Complete the creation of VexFlow Beams in this measure
     */
    public finalizeBeams(): void {
        return;
    }

    /**
     * Complete the creation of VexFlow Tuplets in this measure
     */
    public finalizeTuplets(): void {
        return;
    }

    // this needs to exist, for some reason, or it won't be found, even though i can't find the usage.
    public layoutStaffEntry(graphicalStaffEntry: GraphicalStaffEntry): void {
        return;
    }

    public graphicalMeasureCreatedCalculations(): void {
        return;
    }


    /**
     * Create the articulations for all notes of the current staff entry
     */
    protected createArticulations(): void {
        return;
    }

    /**
     * Create the ornaments for all notes of the current staff entry
     */
    protected createOrnaments(): void {
        return;
    }

    protected createFingerings(voiceEntry: GraphicalVoiceEntry): void {
        return;
    }

    /**
     * Return the VexFlow Stave corresponding to this graphicalMeasure
     * @returns {VF.Stave}
     */
    public getVFStave(): VF.Stave {
        return this.stave;
    }
}
