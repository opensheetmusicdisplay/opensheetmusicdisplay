import { vi } from "vitest";
import { TestUtils } from "./TestUtils";
import { OpenSheetMusicDisplay } from "../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowVoiceEntry } from "../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { VexFlowMeasure } from "../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { StaffLine } from "../../src/MusicalScore/Graphical/StaffLine";
import { MusicSystem } from "../../src/MusicalScore/Graphical/MusicSystem";

/** Shared staff-scale test setup. */
export class StaffScaleFixture {
    /** The container of the current test's OSMD. */
    public container: HTMLElement;
    /** The current test's OSMD. */
    public osmd: OpenSheetMusicDisplay;

    /** Creates the fixture and registers its setup and teardown (beforeEach, afterEach) in the current describe(). */
    public static register(): StaffScaleFixture {
        const fixture: StaffScaleFixture = new StaffScaleFixture();
        beforeEach(() => {
            fixture.container = TestUtils.getDivElement(document);
            fixture.container.style.width = "1000px";
            fixture.osmd = TestUtils.createOpenSheetMusicDisplay(fixture.container);
        });
        afterEach(() => {
            vi.restoreAllMocks();
            fixture.osmd.clear();
            fixture.container.remove();
        });
        return fixture;
    }

    /** Loads a test sample (see TestUtils.getScore()) into the current test's OSMD, sets the scale (Staff.Scale) of its first staves,
     * one per given scale, and renders it.
     */
    public async loadScaled(sample: string, scales: number[], staffHeight?: number): Promise<void> {
        if (staffHeight !== undefined) {
            this.osmd.EngravingRules.StaffHeight = staffHeight;
        }
        await this.osmd.load(TestUtils.getScore(sample));
        this.rescale(scales);
    }

    /** Sets the first staff scales on the loaded sheet and renders it. */
    public rescale(scales: number[]): void {
        scales.forEach((scale: number, index: number) => {
            this.osmd.Sheet.Staves[index].Scale = scale;
        });
        this.osmd.render();
    }

    /** Renders every staff at the same scale. */
    public rescaleAll(scale: number): void {
        this.rescale(this.osmd.Sheet.Staves.map(() => scale));
    }

    /** All rendered staff lines in page order. */
    public staffLines(): StaffLine[] {
        return this.systems().flatMap(system => system.StaffLines);
    }

    /** All rendered systems in page order. */
    public systems(): MusicSystem[] {
        return this.osmd.GraphicSheet.MusicPages.flatMap(page => page.MusicSystems);
    }

    /** The first system of the first page of the rendered sheet. */
    public firstSystem(): MusicSystem {
        return this.osmd.GraphicSheet.MusicPages[0].MusicSystems[0];
    }

    /** The VexFlow notes of the given staff, in order. */
    public vfNotesOfStaff(staffIndex: number): any[] {
        return this.measuresOfStaff(staffIndex).flatMap(measure => measure.staffEntries.flatMap(entry =>
            entry.graphicalVoiceEntries.map(gve => (gve as VexFlowVoiceEntry).vfStaveNote as any))).filter(vfNote => vfNote);
    }

    /** The measures of the given staff, in all systems. */
    public measuresOfStaff(staffIndex: number): VexFlowMeasure[] {
        return this.osmd.GraphicSheet.MeasureList.map(measures => measures[staffIndex] as VexFlowMeasure).filter(measure => measure);
    }
}

/** Methods of a recording context that return something other than the context, by method name. */
export type ContextOverrides = { [method: string]: (...args: any[]) => any };

/** A drawing context that passes every method call on it, with its arguments, to record(). */
function proxyContext(record: (method: string, args: any[]) => void, overrides: ContextOverrides = {}): any {
    const context: any = new Proxy({}, {
        get: (target: any, method: string): any => (...args: any[]): any => {
            record(method, args);
            return overrides[method] ? overrides[method](...args) : context;
        },
    });
    return context;
}

/** A drawing context that records the arguments of every method called on it, by method name (see proxyContext()). */
export function recordingContext(overrides: ContextOverrides = {}): { calls: { [method: string]: any[][] }, context: any } {
    const calls: { [method: string]: any[][] } = { arc: [], quadraticCurveTo: [], fillRect: [] };
    const context: any = proxyContext((method: string, args: any[]): void => {
        (calls[method] ??= []).push(args);
    }, overrides);
    return { calls, context };
}

/** The extents [left, right] in px of the repeat dots of a barline of the measure as drawn. */
export function repeatDotExtents(measure: VexFlowMeasure, barline: any): [number, number][] {
    const stave: any = measure.getVFStave(); // any = VF.Stave
    const { calls, context } = recordingContext();
    const originalContext: any = stave.context;
    stave.context = context;
    try {
        barline.draw(stave);
    } finally {
        stave.context = originalContext;
    }
    if (calls.arc.length === 0) {
        throw new Error(`measure ${measure.MeasureNumber}: no repeat dots drawn at its barline`);
    }
    return calls.arc.map(([x, , radius]: number[]) => [x - radius, x + radius]);
}

/** The optional parts of a MusicXML note built by note(). */
export interface NoteOptions {
    /** Adds an <alter> and the <accidental> of that alter (-1 flat, 0 natural, 1 sharp). */
    alter?: number;
    /** Makes the note a chord note (<chord/>). */
    chord?: boolean;
    /** The voice, 1 by default. */
    voice?: number;
    /** The staff (<staff>), none by default. */
    staff?: number;
    /** Elements after the <type>, before the accidental (e.g. <dot/>, <time-modification>, <stem>). */
    extra?: string;
    /** The content of the note's <notations> (e.g. ornaments, a tuplet), none by default. */
    notations?: string;
}

/** A MusicXML note of the given pitch, duration (in the score's divisions) and type. */
export function note(step: string, octave: number, duration: number, type: string, options: NoteOptions = {}): string {
    const accidentals: { [alter: number]: string } = { [-1]: "flat", 0: "natural", 1: "sharp" };
    const alter: string = options.alter === undefined ? "" : `<alter>${options.alter}</alter>`;
    const accidental: string = options.alter === undefined ? "" : `<accidental>${accidentals[options.alter]}</accidental>`;
    const staff: string = options.staff === undefined ? "" : `<staff>${options.staff}</staff>`;
    const notations: string = options.notations ? `<notations>${options.notations}</notations>` : "";
    return `<note>${options.chord ? "<chord/>" : ""}<pitch><step>${step}</step>${alter}<octave>${octave}</octave></pitch>` +
        `<duration>${duration}</duration><voice>${options.voice ?? 1}</voice><type>${type}</type>${options.extra ?? ""}` +
        `${accidental}${staff}${notations}</note>`;
}

/** First-measure <attributes>: the divisions per quarter, C major, 4/4 and a G clef, for a piano also an F clef on staff 2. */
export function attributes(divisions: number, piano: boolean = false): string {
    return `<attributes><divisions>${divisions}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>` +
        `${piano ? "<staves>2</staves>" : ""}<clef number="1"><sign>G</sign><line>2</line></clef>` +
        `${piano ? '<clef number="2"><sign>F</sign><line>4</line></clef>' : ""}</attributes>`;
}

/** A MusicXML score of the given parts, each a list of measure contents. The parts are named P1, P2 and so on. */
export function partwise(parts: string[][]): string {
    const ids: string[] = parts.map((_, index) => `P${index + 1}`);
    return "<?xml version=\"1.0\" encoding=\"UTF-8\"?><score-partwise version=\"3.1\"><part-list>" +
        ids.map(id => `<score-part id="${id}"><part-name>${id}</part-name></score-part>`).join("") + "</part-list>" +
        parts.map((measures, index) => `<part id="${ids[index]}">` +
            measures.map((content, i) => `<measure number="${i + 1}">${content}</measure>`).join("") + "</part>").join("") + "</score-partwise>";
}
