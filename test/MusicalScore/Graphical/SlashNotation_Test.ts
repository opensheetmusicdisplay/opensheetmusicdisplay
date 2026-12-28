import { expect } from "vitest";
import Vex from "vexflow";
import { VexFlowGraphicalNote } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowGraphicalNote";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { IOSMDOptions } from "../../../src/OpenSheetMusicDisplay/OSMDOptions";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";
import { GraphicalStaffEntry } from "../../../src/MusicalScore/Graphical/GraphicalStaffEntry";
import { MusicSheet } from "../../../src/MusicalScore/MusicSheet";
import { MusicSheetReader } from "../../../src/MusicalScore/ScoreIO/MusicSheetReader";
import { AccidentalEnum } from "../../../src/Common/DataObjects/Pitch";
import { TransposeCalculator } from "../../../src/Plugins/Transpose/TransposeCalculator";
import { Note } from "../../../src/MusicalScore/VoiceData/Note";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { GraphicalInstantaneousDynamicExpression } from "../../../src/MusicalScore/Graphical/GraphicalInstantaneousDynamicExpression";
import { IXmlElement } from "../../../src/Common/FileIO/Xml";

/** Slash notation (`<measure-style><slash>`): slashes on the beats instead of the notes, or with use-stems="yes" slashes in the
 *  rhythm of the notes. And signs for repeated beats (`<measure-style><beat-repeat>`). */
describe("Slash notation", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "1400px";
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    // --- made-up scores, with four divisions to a quarter ---

    const types: { [duration: number]: string } = {
        0.5: "32nd", 1: "16th", [4 / 3]: "eighth", 2: "eighth", 4: "quarter", 6: "quarter", 8: "half", 16: "whole",
    };
    interface INoteXml { voice?: number, staff?: number, alter?: number, notations?: string, extra?: string }
    function note(pitch: string, duration: number = 4, { voice = 1, staff, alter, notations, extra = "" }: INoteXml = {}): string {
        return `<note>${pitch === "rest" ? "<rest/>" :
            `<pitch><step>${pitch[0]}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${pitch[1]}</octave></pitch>`}
            <duration>${duration}</duration><voice>${voice}</voice><type>${types[duration]}</type>
            ${staff ? `<staff>${staff}</staff>` : ""}${extra}${notations ? `<notations>${notations}</notations>` : ""}</note>`;
    }
    const fourQuarters: string = note("C5").repeat(4);

    /** @param content the elements in `<slash>` */
    function slash(type: "start" | "stop", content: string = "<slash-type>quarter</slash-type>", staff?: number, useStems: string = "no"): string {
        return `<attributes><measure-style${staff ? ` number="${staff}"` : ""}><slash type="${type}" use-stems="${useStems}">${content}</slash>
            </measure-style></attributes>`;
    }
    const start: string = slash("start");
    const stop: string = slash("stop");
    const forward: (duration: number) => string = (duration) => `<forward><duration>${duration}</duration></forward>`;
    const backup: string = "<backup><duration>16</duration></backup>";
    const chord: (root: string) => string = (root) =>
        `<harmony><root><root-step>${root}</root-step></root><kind text="maj7">major-seventh</kind></harmony>`;

    /** @param parts the measures of each part */
    function score(parts: string[][], beats: number = 4, beatType: number = 4, staves: number = 1): string {
        const attributes: string = `<attributes><divisions>4</divisions><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>
            <staves>${staves}</staves></attributes>`;
        return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">
            <part-list>${parts.map((_, i) => `<score-part id="P${i}"><part-name>Part</part-name></score-part>`).join("")}</part-list>
            ${parts.map((measures, i) => `<part id="P${i}">${measures.map((measure, m) =>
                `<measure number="${m + 1}">${m === 0 ? attributes : ""}${measure}</measure>`).join("")}</part>`).join("")}
            </score-partwise>`;
    }

    async function render(xml: string): Promise<void> {
        await osmd.load(xml);
        osmd.render();
    }

    function group(measureIndex: number, staffIndex: number = 0): Element {
        return container.querySelector(`#osmd-m${measureIndex}-${staffIndex}`);
    }

    /** The left edges of the slashes in a measure, in pixels. */
    function slashes(measureIndex: number, staffIndex: number = 0): number[] {
        return Array.from(group(measureIndex, staffIndex).querySelectorAll(".vf-slashes path"),
            (path: Element): number => path.getBoundingClientRect().left);
    }

    /** The number of slashes in each measure of a staff. */
    function slashCounts(staffIndex: number = 0): number[] {
        return osmd.Sheet.SourceMeasures.map((_, m) => slashes(m, staffIndex).length);
    }

    /** The left edges of the noteheads and rests in a measure that aren't transparent, in pixels. */
    function heads(measureIndex: number, staffIndex: number = 0): number[] {
        return Array.from(group(measureIndex, staffIndex).querySelectorAll(".vf-notehead"))
            .filter((head: Element): boolean => !head.outerHTML.includes("#00000000"))
            .map((head: Element): number => head.getBoundingClientRect().left);
    }

    /** The left edges of the chord symbols, in pixels. */
    function chordSymbols(): number[] {
        return Array.from(container.querySelectorAll("text")).filter((text: Element): boolean => text.textContent.includes("maj7"))
            .map((text: Element): number => text.getBoundingClientRect().left);
    }

    function expectApart(xs: number[], distance: number): void {
        for (let i: number = 1; i < xs.length; i++) {
            expect(xs[i] - xs[i - 1], `distance of ${xs}`).to.be.greaterThan(distance);
        }
    }

    // --- what is drawn ---

    it("draws slashes instead of the notes in whole and partial measures, up to the stop", async () => {
        await render(score([[fourQuarters, note("C5") + start + note("C5").repeat(3), note("C5", 16), stop + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([0, 3, 4, 0]);
        expect([0, 1, 2, 3].map(m => heads(m).length)).to.deep.equal([4, 1, 0, 4]);
        expect(slashes(1)[0], "slashes after the note").to.be.greaterThan(heads(1)[0]);
        expectApart(slashes(1), 15);
        expectApart(slashes(2), 15);
    });

    it("stops within a measure, and draws the notes after it", async () => {
        await render(score([[start + note("C5").repeat(2) + stop + note("C5").repeat(2)]]));
        expect(slashCounts()).to.deep.equal([2]);
        expect(heads(0)).to.have.length(2);
        expect(heads(0)[0]).to.be.greaterThan(slashes(0)[1]);
    });

    it.each([["", ""], [" with a chord symbol", chord("C")]])("keeps a slash near the end of the measure before the barline%s", async (_, symbol) => {
        await render(score([[forward(15) + start + symbol + forward(1), stop + fourQuarters]]));
        const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[1][0] as VexFlowMeasure).getVFStave();
        const barline: number = container.querySelector("svg").getBoundingClientRect().left + stave.getX();
        const slashBox: DOMRect = group(0).querySelector(".vf-slashes path").getBoundingClientRect();
        expect(slashBox.right).to.be.lessThan(barline);
        chordSymbols().forEach(x => expect(x).to.be.closeTo(slashBox.left, 10));
    });

    it("draws slashes without a use-stems attribute", async () => {
        await render(score([[start.replace(' use-stems="no"', "") + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([4]);
    });

    it("fills measures with only a <forward> or nothing", async () => {
        await render(score([[start + forward(16), "", stop + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([4, 4, 0]);
        expectApart(slashes(0), 15);
        expectApart(slashes(1), 15);
        expect(osmd.Sheet.SourceMeasures.map(measure => measure.Duration.RealValue)).to.deep.equal([1, 1, 1]);
    });

    it("makes room for short slashes, with and without a note", async () => {
        await render(score([[slash("start", "<slash-type>16th</slash-type>") + note("C5", 16), ""]]));
        expect(slashCounts()).to.deep.equal([16, 16]);
        expectApart(slashes(0), 20);
        expectApart(slashes(1), 20);
    });

    it.each([
        ["6/8", 6, 8, "", 2], ["12/8", 12, 8, "", 4], ["3/8", 3, 8, "", 3], ["2/2", 2, 2, "", 2], ["3/4", 3, 4, "", 3],
        ["6/8 with a slash-dot", 6, 8, "<slash-type>quarter</slash-type><slash-dot/>", 2],
        ["6/8 in eighths", 6, 8, "<slash-type>eighth</slash-type>", 6],
        ["6/4 with a dotted whole", 6, 4, "<slash-type>whole</slash-type><slash-dot/>", 1],
        ["an unknown slash-type", 3, 4, "<slash-type>crotchet</slash-type>", 3],
    ])("draws a slash per <slash-type> or beat: %s", async (_, beats: number, beatType: number, content: string, expected: number) => {
        await render(score([[slash("start", content), stop + forward(16 * beats / beatType)]], beats, beatType));
        expect(slashCounts()).to.deep.equal([expected, 0]);
    });

    it("draws a slash per beat of the time signature, also of one given with the slashes or after their start", async () => {
        const time: (beats: number, beatType: number) => string = (beats, beatType) =>
            `<attributes><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time></attributes>`;
        const startWithTime: string = start.replace("<slash-type>quarter</slash-type>", "")
            .replace("<attributes>", "<attributes><time><beats>6</beats><beat-type>8</beat-type></time>");
        await render(score([[fourQuarters, startWithTime + forward(12), time(2, 2) + forward(16), time(3, 8) + forward(6), time(3, 4)]]));
        expect(slashCounts()).to.deep.equal([0, 2, 2, 3, 3]);
    });

    it("keeps the voices of <except-voice> beside the slashes", async () => {
        await render(score([[slash("start", "<slash-type>quarter</slash-type><except-voice>2</except-voice>") +
            note("A4", 16) + backup + note("E5", 8, { voice: 2 }).repeat(2)]]));
        expect(slashCounts()).to.deep.equal([4]);
        expect(heads(0)).to.have.length(2);
    });

    it.each([["notes and a <forward>", note("C5") + forward(12)], ["a chord symbol over a <forward>", chord("C") + forward(16)],
        ["only a chord symbol", chord("C")], ["nothing", ""], ["chord symbols, the last without a <forward>", chord("C") + forward(8) + chord("G")],
        ["a note, and a chord symbol without a <forward>", note("C5") + chord("G")],
    ])("reports no wrong duration for slashes over %s", async (_, content) => {
        for (const others of [[], [[fourQuarters, fourQuarters, fourQuarters]]]) {
            await render(score([[start + content, content, stop + fourQuarters], ...others]));
            expect(slashCounts()).to.deep.equal([4, 4, 0]);
            expect(osmd.Sheet.SourceMeasures.map(measure => measure.Duration.RealValue)).to.deep.equal([1, 1, 1]);
            expect(osmd.Sheet.SourceMeasures.map(measure => measure.getErrorInMeasure(0))).to.deep.equal([false, false, false]);
        }
    });

    it.each([["a <forward>", forward(8)], ["a note", note("C5", 8)],
    ])("fills the measure from a chord symbol where slashes start, after %s", async (_, before) => {
        await render(score([[before + start + chord("G"), stop + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([2, 0]);
        expect(osmd.Sheet.SourceMeasures.map(measure => measure.Duration.RealValue)).to.deep.equal([1, 1]);
        expect(osmd.Sheet.SourceMeasures.map(measure => measure.getErrorInMeasure(0))).to.deep.equal([false, false]);
    });

    it("draws a slash for the shortest part of a measure", async () => {
        await render(score([[forward(12287) + start + chord("C") + forward(1) + stop]]).replace("<divisions>4<", "<divisions>3072<"));
        expect(slashCounts()).to.deep.equal([1]);
    });

    /** The same score with eight divisions to a quarter, for 32nds. */
    const with32nds: (xml: string) => string = (xml) => xml.replace("<divisions>4<", "<divisions>8<")
        .replace(/<duration>([\d.]+)</g, (_, duration: string) => `<duration>${+duration * 2}<`);

    it("makes room for a single short slash, not for a measure of them", async () => {
        const short: string = slash("start", "<slash-type>32nd</slash-type>");
        for (const [before, startSlash, after] of [["", short, forward(15.5)], [forward(15.5), short, ""], [note("C5"), short, forward(11.5)],
            [note("C5", 0.5), start, forward(15)]]) {
            const measure: string = before + startSlash + forward(0.5) + stop + after;
            await render(with32nds(score([Array(8).fill(measure)])));
            expect(slashCounts()).to.deep.equal(Array(8).fill(1));
            expect(osmd.GraphicSheet.MusicPages[0].MusicSystems.length, "not a system for each measure").to.be.lessThan(4);
            if (before.includes("<note>")) {
                expect(slashes(1)[0] - heads(1)[0]).to.be.greaterThan(10);
            }
        }
    });

    it("keeps the slashes of short parts next to each other apart, before the barline", async () => {
        const eighthSlash: string = slash("start", "<slash-type>eighth</slash-type>");
        await render(with32nds(score([Array(2).fill(forward(15) + start + forward(0.5) + stop + eighthSlash + forward(0.5) + stop)])));
        expect(slashCounts()).to.deep.equal([2, 2]);
        expectApart(slashes(0), 17);
        expectApart(slashes(1), 17);
        for (const count of [8, 32]) {
            const many: string = (start + forward(0.5) + stop).repeat(count) + forward(16 - count / 2);
            await render(with32nds(score([[fourQuarters, many, many]])));
            for (const m of [1, 2]) {
                const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[m][0] as VexFlowMeasure).getVFStave();
                const barline: number = container.querySelector("svg").getBoundingClientRect().left + stave.getX();
                expect(slashes(m)).to.have.length(count);
                expectApart(slashes(m), 17);
                expect(slashes(m)[0], "after the barline before them").to.be.greaterThan(barline);
            }
        }
    });

    it("draws slashes on all staves of a part, or on the staff of the number", async () => {
        const bothHands: string = note("C5", 16, { staff: 1 }) + backup + note("C4", 4, { staff: 2, voice: 5 }).repeat(4);
        await render(score([[start + bothHands, stop + slash("start", undefined, 2) + bothHands, slash("stop", undefined, 2) + bothHands]], 4, 4, 2));
        expect(slashCounts(0)).to.deep.equal([4, 0, 0]);
        expect(slashCounts(1)).to.deep.equal([4, 4, 0]);
        expect(heads(1, 0)).to.have.length(1);
        expect(heads(1, 1)).to.have.length(0);
    });

    it("aligns the slashes with the notes of other staves, over a system break too", async () => {
        const count: number = 16;
        await render(score([[start, ...Array(count - 1).fill("")], Array(count).fill(note("C5", 2).repeat(8))]));
        expect(osmd.GraphicSheet.MusicPages[0].MusicSystems.length, "premise: several systems").to.be.greaterThan(1);
        for (let m: number = 0; m < count; m++) {
            const notes: number[] = heads(m, 1);
            expect(slashes(m)).to.have.length(4);
            slashes(m).forEach((x, beat) => expect(x, `measure ${m + 1}, beat ${beat + 1}`).to.be.closeTo(notes[beat * 2], 2));
        }
    });

    it.each([["its own staff", 0], ["another staff", 1]])("spreads the slashes over a measure with a whole-measure rest in %s", async (_, restStaff) => {
        const rest: string = note("rest", 16).replace("<rest/>", '<rest measure="yes"/>');
        await render(score([[start]]));
        const firstSlash: number = slashes(0)[0];
        await render(score(restStaff === 0 ? [[start + rest]] : [[start], [rest]]));
        const xs: number[] = slashes(0);
        expect(xs).to.have.length(4);
        expect(xs[0], "at the start of the measure, not at the rest in its middle").to.be.closeTo(firstSlash, 2);
        [2, 3].forEach(i => expect(xs[i] - xs[i - 1], `distances of ${xs}`).to.be.closeTo(xs[1] - xs[0], 2));
    });

    it.each([[320, "16th"], [320, "64th"], [400, "16th"], [400, "64th"], [600, "32nd"],
    ])("keeps short slashes inside a page %s px wide: %s", async (width, type) => {
        container.style.width = `${width}px`;
        await render(score([[slash("start", `<slash-type>${type}</slash-type>`) + note("C5", 16)]]));
        const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[0][0] as VexFlowMeasure).getVFStave();
        const left: number = container.querySelector("svg").getBoundingClientRect().left;
        expect(slashes(0)[0]).to.be.greaterThan(left + stave.getNoteStartX());
        expectApart(slashes(0), 0);
        const lastSlash: Element = Array.from(group(0).querySelectorAll(".vf-slashes path")).pop();
        expect(lastSlash.getBoundingClientRect().right).to.be.lessThan(left + stave.getNoteEndX());
    });

    it.each([["after", 2, 4], ["before", 4, 2]])("keeps short slashes %s a note between slashes apart from it on a narrow page", async (_, before, after) => {
        const part: (count: number) => string = (count) => slash("start", `<slash-type>${count === 4 ? "16th" : "quarter"}</slash-type>`) +
            forward(count === 4 ? 4 : 8) + stop;
        for (const width of [320, 360, 400]) {
            container.style.width = `${width}px`;
            await render(score([[part(before) + note("B4") + part(after)]]));
            const boxes: DOMRect[] = Array.from(group(0).querySelectorAll(".vf-slashes path"), path => path.getBoundingClientRect());
            const head: DOMRect = Array.from(group(0).querySelectorAll(".vf-notehead"))
                .find(element => !element.outerHTML.includes("#00000000")).getBoundingClientRect();
            boxes.splice(before, 0, head);
            const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[0][0] as VexFlowMeasure).getVFStave();
            expect(boxes).to.have.length(7);
            for (let i: number = 1; i < boxes.length; i++) {
                expect(boxes[i].left, `box ${i} at ${width} px`).to.be.at.least(boxes[i - 1].right);
            }
            expect(boxes[6].right).to.be.lessThan(container.querySelector("svg").getBoundingClientRect().left + stave.getNoteEndX());
        }
    });

    it("keeps the slashes of parts next to each other apart on a narrow page, over notes in one of them", async () => {
        container.style.width = "320px";
        for (const type of ["eighth", "16th"]) {
            await render(score([[slash("start", `<slash-type>${type}</slash-type>`) + note("C5", 8) + stop + start + forward(8)]]));
            const boxes: DOMRect[] = Array.from(group(0).querySelectorAll(".vf-slashes path"), path => path.getBoundingClientRect());
            expect(boxes).to.have.length(type === "eighth" ? 6 : 10);
            for (let i: number = 1; i < boxes.length; i++) {
                expect(boxes[i].left, `slash ${i + 1}, ${type}`).to.be.at.least(boxes[i - 1].right);
            }
        }
    });

    it("draws no slash mirrored where there is no room for it", async () => {
        container.style.width = "320px";
        const sixteenth: string = note("C5", 1).replace("undefined", "16th");
        const key: string = "<attributes><key><fifths>7</fifths></key></attributes>";
        await render(score([[key + (sixteenth + slash("start", "<slash-type>16th</slash-type>") + sixteenth + stop).repeat(8)]]));
        expect(slashes(0)).to.have.length(8);
        for (const path of Array.from(group(0).querySelectorAll(".vf-slashes path"))) {
            const xs: number[] = path.getAttribute("d").match(/-?[\d.]+/g).map(Number).filter((_, i) => i % 2 === 0);
            expect(xs[2], "the top is to the right of the bottom").to.be.greaterThan(xs[1]);
        }
    });

    it("spreads the slashes beside a hidden part", async () => {
        await render(score([[start], [note("C5", 2).repeat(8)]]));
        osmd.Sheet.Instruments[1].Visible = false;
        osmd.updateGraphic();
        osmd.render();
        expect(slashCounts()).to.deep.equal([4]);
        expectApart(slashes(0), 15);
    });

    it("aligns the first slash with the main note after grace notes in another staff", async () => {
        const grace: string = note("D5", 2).replace("<note>", "<note><grace/>").replace(/<duration>.*?<\/duration>/, "");
        await render(score([[start + fourQuarters], [grace.repeat(3) + fourQuarters]]));
        expect(heads(0, 1)).to.have.length(7);
        expect(slashes(0)[0]).to.be.closeTo(heads(0, 1)[0], 2); // (the grace notes are drawn after their main note)
    });

    it("aligns the slashes with the drawn notes of other staves, not with those under a measure repeat sign or in tablature", async () => {
        const uneven: string = note("C5", 8) + note("C5", 2).repeat(4);
        const repeat: (type: string) => string = (type) =>
            `<attributes><measure-style><measure-repeat type="${type}">1</measure-repeat></measure-style></attributes>`;
        const tab: string = "<attributes><clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines></staff-details></attributes>";
        const fret: string = "<technical><string>1</string><fret>5</fret></technical>";
        const unevenTab: string = note("C5", 8, { notations: fret }) + note("C5", 2, { notations: fret }).repeat(4);
        for (const other of [[uneven, repeat("start") + uneven], [tab + unevenTab, unevenTab]]) {
            await render(score([[start, "CDGA".split("").map(root => chord(root) + forward(4)).join("")], other]));
            for (const pass of ["first", "second"]) {
                const xs: number[] = slashes(1);
                [2, 3].forEach(i => expect(xs[i] - xs[i - 1], `distances of ${xs}`).to.be.closeTo(xs[1] - xs[0], 2));
                chordSymbols().forEach((x, i) => expect(x, `chord symbol ${i + 1}, ${pass} render`).to.be.closeTo(xs[i], 5));
                osmd.render();
            }
        }
    });

    it("reads a stop before a start that comes earlier in the measure, after a <backup>", async () => {
        await render(score([[note("C5").repeat(2) + stop + note("C5").repeat(2) + backup + start, fourQuarters]]));
        expect(slashCounts()).to.deep.equal([2, 0]);
    });

    it("draws the slashes of a pickup measure, whose length comes from the notes of any staff", async () => {
        for (const slashedStaff of [0, 1]) {
            const parts: string[][] = [[start, ""], [note("C5"), fourQuarters]];
            await render(score(slashedStaff === 0 ? parts : parts.reverse()));
            expect(slashCounts(slashedStaff)).to.deep.equal([1, 4]);
            expect(osmd.Sheet.SourceMeasures.map(measure => measure.Duration.RealValue)).to.deep.equal([0.25, 1]);
            expect([0, 1].map(staff => osmd.Sheet.SourceMeasures[0].getErrorInMeasure(staff)), "wrong durations").to.deep.equal([false, false]);
        }
    });

    it("keeps the length of a measure without notes where slashes end, or have stems", async () => {
        for (const content of [slash("start", undefined, undefined, "yes"), stop, start + stop]) {
            await render(score([[fourQuarters, content + forward(16), stop + fourQuarters]]));
            expect(osmd.Sheet.SourceMeasures.map(measure => measure.Duration.RealValue)).to.deep.equal([1, 0, 1]);
        }
        for (const [first, second] of [[start + fourQuarters, stop + forward(16)], [fourQuarters, forward(16) + start]]) {
            await render(score([[first, second, stop + fourQuarters]]));
            expect(osmd.Sheet.SourceMeasures.map(measure => measure.Duration.RealValue)).to.deep.equal([1, 0, 1]);
        }
    });

    it("draws slashes on a tablature staff too", async () => {
        const fret: string = note("C4", 4, { notations: "<technical><string>2</string><fret>1</fret></technical>" });
        const tablature: string = "<clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines></staff-details>";
        await render(score([[fret.repeat(4), start + fret.repeat(4), stop + fret.repeat(4)]])
            .replace("<staves>1</staves>", tablature));
        expect(osmd.GraphicSheet.MeasureList[1][0].isTabMeasure, "premise: a tablature measure").to.equal(true);
        expect(slashCounts()).to.deep.equal([0, 4, 0]);
        expectApart(slashes(1), 15);
    });

    // --- what belongs to the notes ---

    /** Three eighths in a beam and a tuplet, in the time of a quarter. */
    function triplet(pitch: string, notations: string[] = []): string {
        return ["begin", "continue", "end"].map((beam, i) => note(pitch, 4 / 3, {
            extra: "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>" +
                `<beam number="1">${beam}</beam>`,
            notations: (i === 1 ? "" : `<tuplet type="${i === 0 ? "start" : "stop"}" bracket="yes"/>`) + (notations[i] ?? ""),
        })).join("");
    }
    /** The same score with twelve divisions to a quarter, for triplets. */
    const withTriplets: (xml: string) => string = (xml) => xml.replace("<divisions>4<", "<divisions>12<")
        .replace(/<duration>([\d.]+)</g, (_, duration: string) => `<duration>${Math.round(+duration * 3)}<`);

    /** The number of elements drawn in the score, except slashes and what is transparent. */
    function drawnBesideSlashes(): number {
        return Array.from(container.querySelectorAll("svg path, svg rect, svg text"))
            .filter((element: Element): boolean => !element.outerHTML.includes("#00000000") && !element.closest(".vf-slashes")).length;
    }

    it("draws nothing of the notes the slashes stand for", async () => {
        const slur: (type: string) => string = (type) => `<slur type="${type}" number="1"/>`;
        await render(withTriplets(score([[
            start + triplet("C6", [slur("start") + "<technical><fingering>3</fingering></technical>", "", slur("stop")]) +
            note("rest") + note("G5", 4, { alter: 1, extra: "<accidental>sharp</accidental>", notations: '<tied type="start"/>' }) +
            note("G5", 4, { alter: 1, notations: '<tied type="stop"/><fermata/>' }),
            note("C5", 8, { notations: '<glissando type="start" number="1"/>' }) + note("C6", 8, { notations: '<glissando type="stop" number="1"/>' }),
        ]])));
        expect(slashCounts()).to.deep.equal([4, 4]);
        const drawn: number = drawnBesideSlashes();
        await render(score([[start, ""]]));
        expect(drawn).to.equal(drawnBesideSlashes());
    });

    it("draws no automatic beams for the notes the slashes stand for, only for those after them", async () => {
        osmd.setOptions({ autoBeam: true });
        const plainTriplet: string = triplet("C5").replace(/<beam.*?<\/beam>/g, "");
        await render(withTriplets(score([[start + note("C5", 2).repeat(4) + plainTriplet.repeat(2),
            note("C5", 2).repeat(4) + stop + note("C5", 2).repeat(4)]])));
        expect(slashCounts()).to.deep.equal([4, 2]);
        expect([0, 1].map(m => group(m).querySelectorAll(".vf-beam").length), "a beam per beat").to.deep.equal([0, 2]);
    });

    it("draws nothing of the notes the slashes stand for at the pitch of a voice beside them", async () => {
        const startBesideVoice2: string = slash("start", "<slash-type>quarter</slash-type><except-voice>2</except-voice>");
        const voice2: string = backup + triplet("C5").repeat(4).replace(/<voice>1/g, "<voice>2").replace(/<beam.*?<\/beam>/g, "");
        await render(withTriplets(score([[startBesideVoice2 + triplet("C5").repeat(4) + voice2]])));
        expect(slashCounts()).to.deep.equal([4]);
        const drawn: number = drawnBesideSlashes();
        await render(withTriplets(score([[startBesideVoice2 + forward(16) + voice2]])));
        expect(drawn).to.equal(drawnBesideSlashes());
    });

    it("draws the accidental of a note after slashes that stand for the same pitch, tied or not", async () => {
        const sharp: string = note("F5", 4, { alter: 1 });
        await render(score([[start + sharp + stop + sharp.repeat(3),
            start + note("F5", 4, { alter: 1, extra: '<tie type="start"/>', notations: '<tied type="start"/>' }) +
            stop + note("F5", 4, { alter: 1, extra: '<tie type="stop"/>', notations: '<tied type="stop"/>' }) + sharp.repeat(2)]]));
        for (const measure of osmd.GraphicSheet.MeasureList) {
            const accidentals: boolean[] = measure[0].staffEntries.map(
                entry => entry.graphicalVoiceEntries[0].notes[0].DrawnAccidental === AccidentalEnum.SHARP);
            expect(accidentals).to.deep.equal([false, true, false, false]);
        }
    });

    it.each([["alone", false], ["beside a part with notes", true],
    ])("places words and dynamics over slashes without notes at their times, %s", async (_, beside) => {
        const words: (text: string) => string = (content) =>
            `<direction placement="above"><direction-type><words>${content}</words></direction-type></direction>`;
        const forte: string = '<direction placement="below"><direction-type><dynamics><f/></dynamics></direction-type></direction>';
        await render(score([[start + forward(16), words("Solo") + forte + forward(8) + words("Tutti") + forward(8),
            words("Fill") + forward(8) + chord("C") + forward(8), stop + fourQuarters], ...(beside ? [Array(4).fill(fourQuarters)] : [])]));
        const middleOf: (element: Element) => number = (element) => {
            const box: DOMRect = element.getBoundingClientRect();
            return (box.left + box.right) / 2;
        };
        const text: (content: string) => DOMRect = (content) => Array.from(container.querySelectorAll("text"))
            .find(element => element.textContent.trim() === content).getBoundingClientRect();
        expect(text("Solo").left).to.be.closeTo(slashes(1)[0], 20);
        expect(text("Tutti").left).to.be.closeTo(slashes(1)[2], 20);
        expect(text("Fill").left).to.be.closeTo(slashes(2)[0], 20);
        const line: StaffLine = osmd.GraphicSheet.MeasureList[1][0].ParentStaffLine;
        const svgLeft: number = container.querySelector("svg").getBoundingClientRect().left;
        const dynamicX: number = svgLeft + line.AbstractExpressions
            .find(expression => expression instanceof GraphicalInstantaneousDynamicExpression).PositionAndShape.AbsolutePosition.x * 10;
        expect(dynamicX).to.be.closeTo(middleOf(group(1).querySelector(".vf-slashes path")), 20);
    });

    // --- chord symbols ---

    it("places a chord symbol over its slash on a narrow page, also if the slash isn't at the note it replaces", async () => {
        container.style.width = "320px";
        for (const count of [8, 16]) {
            await render(with32nds(score([[start + chord("C") + note("C5", 8) + chord("G") + note("C5", 8 / count).repeat(count)]])));
            const [first, second]: number[] = chordSymbols();
            expect(first).to.be.closeTo(slashes(0)[0], 12);
            expect(second, `over ${count} notes`).to.be.closeTo(slashes(0)[2], 12);
        }
    });

    it("keeps the order of chord symbols and cursor positions on a narrow page, also between the slashes", async () => {
        const thirtySeconds: (count: number) => string = (count) => note("C5", 0.5).repeat(count);
        const measure: string = start + chord("C") + note("C5", 8) + chord("G") + thirtySeconds(2) + chord("A") + thirtySeconds(14);
        for (const width of [320, 500, 700]) {
            container.style.width = `${width}px`;
            await render(with32nds(score([[measure]])));
            expectApart(chordSymbols(), 0);
            const cursorPositions: number[] = [];
            for (osmd.cursor.show(); !osmd.cursor.Iterator.EndReached; osmd.cursor.next()) {
                cursorPositions.push(parseFloat(osmd.cursor.cursorElement.style.left));
            }
            expect(cursorPositions).to.have.length(17);
            expectApart(cursorPositions, 0);
        }
    });

    it.each([["a <forward>", forward(8)], ["half notes", note("C5", 8)], ["half rests", note("rest", 8)], ["quarters", note("C5").repeat(2)],
    ])("makes no more room than needed for chord symbols over slashes, with %s in the measure", async (_, half) => {
        const measure: string = (chord("C") + half).repeat(2);
        await render(score([[start + measure, measure]]));
        expect(slashes(1)[1] - slashes(1)[0]).to.be.within(30, 65);
    });

    it.each([["notes", note], ["rests", (_: string, duration: number): string => note("rest", duration)],
        ["a <forward>", (_: string, duration: number): string => forward(duration)],
    ])("places chord symbols over their slashes, with %s in the measure", async (_, filling: (pitch: string, duration: number) => string) => {
        await render(score([[
            start + chord("C") + filling("C5", 8) + chord("G") + filling("C5", 8),
            "CDGA".split("").map(root => chord(root) + filling("C5", 4)).join(""),
            stop + fourQuarters,
        ]]));
        const chords: number[] = chordSymbols();
        const [beat1, , beat3] = slashes(0);
        const places: number[] = [beat1, beat3, ...slashes(1)];
        expect(chords).to.have.length(6);
        places.forEach((x, i) => expect(chords[i], `chord symbol ${i + 1}`).to.be.closeTo(x, 10));
        expectApart(chords, 45); // they are about 45 pixels wide
    });

    it.each([["below", 0], ["above", 1]])("places chord symbols over their slashes with the notes in a staff %s", async (_, slashedStaff) => {
        const chart: string[] = [start + "CDGA".split("").map(root => chord(root) + forward(4)).join("")];
        const notes: string[] = [note("C5", 2).repeat(8)];
        await render(score(slashedStaff === 0 ? [chart, notes] : [notes, chart]));
        expect(chordSymbols()).to.have.length(4);
        chordSymbols().forEach((x, i) => expect(x, `chord symbol ${i + 1}`).to.be.closeTo(slashes(0, slashedStaff)[i], 10));
    });

    it("places a second chord symbol within a slashed whole note over its slash", async () => {
        await render(score([[start + chord("C") + note("C5", 16) + "<backup><duration>8</duration></backup>" + chord("G") + forward(8)]]));
        const chords: number[] = chordSymbols();
        expect(chords[0]).to.be.closeTo(slashes(0)[0], 10);
        expect(chords[1]).to.be.closeTo(slashes(0)[2], 10);
    });

    // --- other features ---

    it("doesn't reduce measures in slashes to a multiple rest measure, unless their instrument is hidden", async () => {
        const rests: string[] = Array(4).fill(note("rest", 16));
        await render(score([rests, [start, "", "", ""]]));
        expect(slashCounts(1)).to.deep.equal([4, 4, 4, 4]);

        osmd.Sheet.Instruments[1].Visible = false;
        osmd.updateGraphic();
        osmd.render();
        expect(container.querySelectorAll(".vf-slashes").length).to.equal(0);
        expect(osmd.Sheet.SourceMeasures[0].multipleRestMeasures).to.equal(4);

        await render(score([[...rests.slice(1), rests[0] + start, stop + fourQuarters]]));
        expect(osmd.Sheet.SourceMeasures[0].multipleRestMeasures, "slashes that start after the last rest").to.equal(4);
    });

    it("lets the cursor stop at the notes the slashes stand for", async () => {
        await render(score([[start + fourQuarters, note("C5", 16)]]));
        osmd.cursor.show();
        const times: number[] = [];
        while (!osmd.cursor.Iterator.EndReached && times.length < 10) {
            times.push(osmd.cursor.Iterator.currentTimeStamp.RealValue);
            osmd.cursor.next();
        }
        expect(times).to.deep.equal([0, 0.25, 0.5, 0.75, 1]);
    });

    it("draws no whole rests over slashes with fillEmptyMeasuresWithWholeRest", async () => {
        osmd.setOptions({ fillEmptyMeasuresWithWholeRest: 1 });
        await render(score([[start, stop]]));
        expect(slashCounts()).to.deep.equal([4, 0]);
        const drawnRests: (m: number) => number = (m) => osmd.GraphicSheet.MeasureList[m][0].staffEntries.length;
        expect([drawnRests(0), drawnRests(1)]).to.deep.equal([0, 1]);
    });

    it("draws a measure repeat sign without slashes over it", async () => {
        const repeat: (type: string) => string = (type) =>
            `<attributes><measure-style><measure-repeat type="${type}">1</measure-repeat></measure-style></attributes>`;
        await render(score([[start + fourQuarters, repeat("start") + fourQuarters, repeat("stop") + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([4, 0, 4]);
        expect(group(1).querySelectorAll(".vf-measure-repeat").length).to.equal(1);
    });

    // --- slashes with stems ---

    const stems: string = slash("start", undefined, undefined, "yes");
    const inChord: (xml: string) => string = (xml) => xml.replace("<note>", "<note><chord/>");
    const tied: (pitch: string, duration: number, type: "start" | "stop") => string = (pitch, duration, type) =>
        note(pitch, duration, { extra: `<tie type="${type}"/>`, notations: `<tied type="${type}"/>` });

    /** The distance of each notehead in a measure below the top staff line, in staff spaces. */
    function headHeights(measureIndex: number, staffIndex: number = 0): number[] {
        const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[measureIndex][staffIndex];
        const top: number = container.querySelector("svg").getBoundingClientRect().top + measure.PositionAndShape.AbsolutePosition.y * 10;
        return Array.from(group(measureIndex, staffIndex).querySelectorAll(".vf-notehead"), (head: Element): number => {
            const { top: headTop, bottom } = head.getBoundingClientRect();
            return ((headTop + bottom) / 2 - top) / 10;
        });
    }

    it("draws notes as slashes on the middle line with their stems, a chord as one, without accidentals", async () => {
        await render(score([[stems + note("C4", 8) + inChord(note("G4", 8)) + note("A5", 4, { alter: 1 }) + note("E5"),
            slash("stop", "", undefined, "yes") + note("A5", 16, { alter: 1 })]]));
        expect(slashCounts(), "slashes without stems").to.deep.equal([0, 0]);
        expect(headHeights(0)).to.have.length(3);
        for (const height of headHeights(0)) {
            expect(height).to.be.closeTo(2, 0.15);
        }
        expect(group(0).querySelectorAll(".vf-stem")).to.have.length(3);
        const accidentals: (m: number) => AccidentalEnum[] = (m) => osmd.GraphicSheet.MeasureList[m][0].staffEntries
            .flatMap(entry => entry.graphicalVoiceEntries).flatMap(entry => entry.notes).map(graphicalNote => graphicalNote.DrawnAccidental);
        expect(accidentals(0)).not.to.include(AccidentalEnum.SHARP);
        expect(accidentals(1), "after the slashes").to.include(AccidentalEnum.SHARP);
        expect(osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers[1].StaffEntries[0].VoiceEntries[0].Notes[0].Pitch.Octave,
               "pitch of the source note").to.equal(2);
    });

    it.each([["G", 2, 0], ["G", 2, -1], ["G", 1, 0], ["F", 4, 0], ["F", 3, 0], ["F", 4, -1], ["C", 3, 0], ["C", 4, 0], ["C", 5, 0], ["percussion", 2, 0]
    ])("draws slashes with stems on the middle line in clef %s on line %s with octave change %s", async (sign, line, octaveChange) => {
        const clef: string = `<attributes><clef><sign>${sign}</sign><line>${line}</line>
            ${octaveChange ? `<clef-octave-change>${octaveChange}</clef-octave-change>` : ""}</clef></attributes>`;
        await render(score([[clef + stems + fourQuarters]]));
        expect(headHeights(0)).to.have.length(4);
        for (const height of headHeights(0)) {
            expect(height).to.be.closeTo(2, 0.15);
        }
    });

    it("keeps slashes with stems on the middle line when transposed, and transposes all notes of a chord", async () => {
        await osmd.load(score([[stems + note("C4") + inChord(note("G4")) + note("C5").repeat(3)]]));
        osmd.TransposeCalculator = new TransposeCalculator();
        osmd.Sheet.Transpose = 5;
        osmd.updateGraphic();
        osmd.render();
        const chordNotes: Note[] = osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers[0].StaffEntries[0].VoiceEntries[0].Notes;
        expect(chordNotes.map(chordNote => chordNote.halfTone - chordNote.Pitch.getHalfTone()), "all notes of the chord").to.deep.equal([5, 5]);
        expect(headHeights(0)).to.have.length(4);
        for (const height of headHeights(0)) {
            expect(height).to.be.closeTo(2, 0.15);
        }
    });

    it("keeps beams, flags and dots, with slash noteheads", async () => {
        const beamed: string = note("A5", 2, { extra: '<beam number="1">begin</beam>' }) + note("C4", 2, { extra: '<beam number="1">end</beam>' });
        const dotted: string = note("E5", 6, { extra: "<dot/>" });
        await render(score([[stems + beamed + dotted + note("G4", 2) + note("C5", 4)]]));
        const notes: any[] = osmd.GraphicSheet.MeasureList[0][0].staffEntries
            .map(entry => (entry.graphicalVoiceEntries[0] as VexFlowVoiceEntry).vfStaveNote);
        expect(notes.map(vfNote => vfNote.note_heads[0].note_type)).to.deep.equal(["s", "s", "s", "s", "s"]);
        expect(notes.map(vfNote => vfNote.dots)).to.deep.equal([0, 0, 1, 0, 0]);
        expect(group(0).querySelectorAll(".vf-beam")).to.have.length(1);
        expect(group(0).querySelectorAll(".vf-flag")).to.have.length(1);
    });

    it("keeps the tuplet of chords drawn as one slash, also if their first note has no notehead", async () => {
        for (const extra of ["", "<notehead>none</notehead>"]) {
            const chords: string = triplet("C4").replace(/<\/note>/g, `${extra}</note>` + inChord(note("E4", 4 / 3)));
            await render(withTriplets(score([[stems + chords + note("C5").repeat(3)]])));
            expect(heads(0)).to.have.length(6);
            expect(group(0).querySelectorAll(".vf-beam")).to.have.length(1);
            expect(group(0).querySelectorAll(".vf-tuplet")).to.have.length(1);
        }
    });

    it("ties a chord drawn as one slash once, also if only its upper notes are tied", async () => {
        await render(score([[stems + note("C4", 8) + inChord(tied("E5", 8, "start")) + inChord(tied("G5", 8, "start")) +
            note("C4", 8) + inChord(tied("E5", 8, "stop")) + inChord(tied("G5", 8, "stop"))]]));
        expect(heads(0)).to.have.length(2);
        const staffEntries: GraphicalStaffEntry[] = osmd.GraphicSheet.MeasureList[0][0].staffEntries;
        expect(staffEntries.flatMap(entry => entry.GraphicalTies)).to.have.length(1);
        expect(staffEntries[0].ties, "the ties its direction depends on").to.have.length(1);
    });

    it("keeps the stem of a chord drawn as one slash if none of its notes has a notehead", async () => {
        const headless: (pitch: string) => string = (pitch) => note(pitch, 4, { extra: "<notehead>none</notehead>" });
        await render(score([[stems + headless("C5") + inChord(headless("E5")) + note("C5").repeat(3)]]));
        expect(osmd.GraphicSheet.MeasureList[0][0].staffEntries[0].graphicalVoiceEntries[0].notes).to.have.length(1);
        expect(group(0).querySelectorAll(".vf-stem")).to.have.length(4);
    });

    it("keeps a hammer-on beside the tie of a chord drawn as one slash", async () => {
        const hammerOn: (type: string) => string = (type) => inChord(note("G4", 8,
            { notations: `<technical><hammer-on type="${type}">${type === "start" ? "H" : ""}</hammer-on></technical>` }));
        await render(score([[stems + tied("C4", 8, "start") + hammerOn("start") + tied("C4", 8, "stop") + hammerOn("stop")]]));
        const tieTypes: string[] = osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(entry => entry.GraphicalTies).map(tie => tie.GetTie.Type);
        expect(tieTypes).to.have.members(["", "H"]);
    });

    it("keeps a tie to each note of a normal chord after a chord drawn as one slash", async () => {
        const chordTied: (type: "start" | "stop") => string = (type) => tied("C4", 8, type) + inChord(tied("E4", 8, type));
        await render(score([[stems + chordTied("start") + slash("stop", undefined, undefined, "yes") + chordTied("stop")]]));
        expect(osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(entry => entry.GraphicalTies)).to.have.length(2);
    });

    it("draws no tie for a hidden note of a chord drawn as one slash", async () => {
        const hidden: (type: "start" | "stop") => string = (type) =>
            inChord(tied("G4", 8, type)).replace("<note>", '<note print-object="no">');
        await render(score([[stems + note("C4", 8) + hidden("start") + note("C4", 8) + hidden("stop")]]));
        expect(heads(0)).to.have.length(2);
        expect(osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(entry => entry.GraphicalTies)).to.have.length(0);
    });

    it("draws smaller slashes for grace and cue notes", async () => {
        const grace: string = note("D5", 2).replace("<note>", "<note><grace/>").replace(/<duration>.*?<\/duration>/, "");
        const cue: string = note("D5").replace("<note>", "<note><cue/>").replace("</type>", "</type><notehead>normal</notehead>");
        await render(score([[stems + note("C5") + grace + note("C5") + cue + note("C5")]]));
        const sizes: number[][] = Array.from(group(0).querySelectorAll(".vf-notehead"), (head: Element): number[] => {
            const { width, height } = head.getBoundingClientRect();
            return [Math.round(width), Math.round(height)];
        }).sort((a, b) => a[0] - b[0]);
        expect(sizes).to.have.length(5);
        for (const [width, height] of sizes.slice(0, 2)) {
            expect(width, `sizes ${sizes}`).to.be.lessThan(sizes[4][0] * 0.8);
            expect(height, `sizes ${sizes}`).to.be.lessThan(sizes[4][1] * 0.8);
        }
    });

    it("keeps a note without a notehead without one", async () => {
        const headless: string = note("C5", 4, { extra: "<notehead>none</notehead>" });
        await render(score([[stems + note("C5") + headless + note("C5").repeat(2)]]));
        expect(heads(0)).to.have.length(3);
        await render(score([[stems + headless + inChord(note("E5")) + note("C5").repeat(3)]]));
        expect(heads(0), "the slash of the other note of a chord").to.have.length(4);
        const beamed: (type: string) => string = (type) =>
            note("C5", 2, { extra: `<notehead>none</notehead><beam number="1">${type}</beam>` }) + inChord(note("E5", 2));
        await render(score([[stems + beamed("begin") + beamed("end") + note("C5").repeat(3)]]));
        expect(group(0).querySelectorAll(".vf-beam"), "the beam of the first notes of the chords").to.have.length(1);
        expect(group(0).querySelectorAll(".vf-flag")).to.have.length(0);
    });

    it("keeps a beam across staves that starts on a chord drawn as one slash if its first note has no notehead", async () => {
        const headlessBegin: string = note("C4", 2, { staff: 1, extra: '<notehead>none</notehead><beam number="1">begin</beam>' });
        const chordNote: string = inChord(note("E5", 2, { staff: 1 }));
        const lowerEnd: string = note("D3", 2, { staff: 2, extra: '<beam number="1">end</beam>' });
        await render(score([[stems + headlessBegin + chordNote + lowerEnd + note("G4", 4, { staff: 1 })]], 2, 4, 2));
        expect(heads(0, 0), "the chord in the upper staff as one slash, and the quarter note").to.have.length(2);
        expect(heads(0, 1), "the slash in the lower staff").to.have.length(1);
        for (const height of [...headHeights(0, 0), ...headHeights(0, 1)]) {
            expect(height, "slash on the middle line").to.be.closeTo(2, 0.15);
        }
        expect(container.querySelectorAll(".vf-beam")).to.have.length(1);
        expect(container.querySelectorAll(".vf-flag")).to.have.length(0);
    });

    it("keeps the ties of a chord drawn as one slash over several notes", async () => {
        const both: string = '<tie type="stop"/><tie type="start"/>';
        const middle: (pitch: string) => string = (pitch) =>
            note(pitch, 4, { extra: both, notations: '<tied type="stop"/><tied type="start"/>' });
        await render(score([[stems + tied("C5", 4, "start") + inChord(tied("E5", 4, "start")) + (middle("C5") + inChord(middle("E5"))).repeat(2) +
            tied("C5", 4, "stop") + inChord(tied("E5", 4, "stop"))]]));
        expect(heads(0)).to.have.length(4);
        expect(osmd.GraphicSheet.MeasureList[0][0].staffEntries.map(entry => entry.GraphicalTies.length)).to.deep.equal([1, 1, 1, 0]);
    });

    it("keeps the fret numbers of a tablature, also of a chord", async () => {
        const tablature: string = "<attributes><clef><sign>TAB</sign><line>5</line></clef><staff-details>" +
            "<staff-lines>6</staff-lines></staff-details></attributes>";
        const fret: (line: number, number: number) => string = (line, number) =>
            note("C4", 4, { notations: `<technical><string>${line}</string><fret>${number}</fret></technical>` });
        const frets: () => string[] = () => Array.from(group(0).querySelectorAll("text"), (text: Element): string => text.textContent);
        const notes: string = fret(2, 1) + inChord(fret(3, 7)) + fret(2, 3).repeat(3);
        await render(score([[tablature + stems + notes]]));
        const fretsInSlashes: string[] = frets();
        expect(fretsInSlashes).to.include.members(["1", "7", "3"]);
        await render(score([[tablature + notes]]));
        expect(fretsInSlashes).to.deep.equal(frets());
    });

    it("draws the accidental of a note tied from a slash with a stem", async () => {
        const sharp: (type: string) => string = (type) =>
            note("F5", 4, { alter: 1, extra: `<tie type="${type}"/>`, notations: `<tied type="${type}"/>` });
        await render(score([[stems + note("C5").repeat(2) + sharp("start") + slash("stop", undefined, undefined, "yes") + sharp("stop")]]));
        expect(osmd.GraphicSheet.MeasureList[0][0].staffEntries.map(entry => entry.graphicalVoiceEntries[0].notes[0].DrawnAccidental))
            .to.deep.equal([AccidentalEnum.NONE, AccidentalEnum.NONE, AccidentalEnum.NONE, AccidentalEnum.SHARP]);
    });

    it("draws the slash of a chord whose first note is hidden", async () => {
        await render(score([[stems + note("C4").replace("<note>", '<note print-object="no">') + inChord(note("E5")) + note("C5").repeat(3)]]));
        expect(heads(0)).to.have.length(4);
        const [hidden, visible]: Note[] = osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers[0].StaffEntries[0].VoiceEntries[0].Notes;
        expect((osmd.EngravingRules.GNote(hidden) as VexFlowGraphicalNote).notehead(), "a note without its own slash").to.deep.equal({ line: 0 });
        osmd.EngravingRules.RenderHiddenNotes = true;
        osmd.render();
        const drawn: Note = osmd.GraphicSheet.MeasureList[0][0].staffEntries[0].graphicalVoiceEntries[0].notes[0].sourceNote;
        expect(drawn === visible, "the slash of the visible note").to.equal(true);
    });

    it("keeps rests, and the voices of <except-voice>, beside slashes with stems", async () => {
        await render(score([[slash("start", "<except-voice>2</except-voice>", undefined, "yes") +
            note("A5", 8) + note("rest", 8) + backup + note("C4", 16, { voice: 2 }), ""]]));
        expect(headHeights(0).filter(height => Math.abs(height - 5) < 0.2), "C4 on its ledger line").to.have.length(1);
        expect(heads(0)).to.have.length(3);
        expect(slashCounts(), "nothing stands for beats without notes").to.deep.equal([0, 0]);
    });

    it("keeps the height of a rest beside slashes with stems", async () => {
        const placed: string = note("rest", 8).replace("<rest/>", "<rest><display-step>C</display-step><display-octave>4</display-octave></rest>");
        const restHeights: number[] = [];
        for (const before of ["", stems]) {
            await render(score([[before + note("A5", 8) + placed]]));
            restHeights.push(headHeights(0)[1]);
        }
        expect(restHeights[1]).to.be.closeTo(restHeights[0], 0.1);
    });

    // --- beat repeats ---

    function beatRepeat(type: "start" | "stop", attributes: string = "", content: string = "<slash-type>quarter</slash-type>"): string {
        return `<attributes><measure-style><beat-repeat type="${type}" ${attributes}>${content}</beat-repeat></measure-style></attributes>`;
    }

    it.each([["", 1], ['slashes="1"', 1], ['slashes="2"', 2], ['slashes="4"', 4], ['slashes="2" use-dots="yes"', 4], ['slashes="99"', 4], ['slashes="-1"', 1],
    ])("draws a sign for each repeated beat (%s)", async (attributes, paths) => {
        await render(score([[note("C5") + beatRepeat("start", attributes) + note("C5").repeat(3), "", beatRepeat("stop") + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([3 * paths, 4 * paths, 0]);
        expect([0, 1, 2].map(m => heads(m).length)).to.deep.equal([1, 0, 4]);
        for (const m of [0, 1]) {
            const lefts: number[] = slashes(m).sort((a, b) => a - b);
            expectApart(lefts.filter((_, i) => i % paths === 0), 15 + (paths - 1) * 9);
        }
    });

    const sixteenths: string = note("C5", 1).repeat(4);
    it.each([["the last beat", sixteenths.repeat(3) + note("C5")], ["beats 1 and 2", note("C5", 8) + sixteenths.repeat(2)],
        ["beats 3 and 4", sixteenths.repeat(2) + note("C5", 8)],
    ])("keeps the signs of repeated beats apart and inside the measure, with little room for %s in another staff", async (_, otherStaff) => {
        const count: number = 12;
        const afterNote: string = beatRepeat("stop") + note("C5") + beatRepeat("start", 'slashes="4"') + note("C5").repeat(3);
        await osmd.load(score([[beatRepeat("start", 'slashes="4"'), ...Array(count - 3).fill(""), afterNote, afterNote],
            Array(count).fill(otherStaff)]));
        for (let width: number = 700; width <= 1500; width += 100) {
            container.style.width = `${width}px`;
            osmd.render();
            for (let m: number = 0; m < count; m++) {
                const boxes: DOMRect[] = Array.from(group(m).querySelectorAll(".vf-slashes path")).map(path => path.getBoundingClientRect())
                    .sort((a, b) => a.left - b.left);
                const note1: Element = Array.from(group(m).querySelectorAll(".vf-notehead")).find(head => !head.outerHTML.includes("#00000000"));
                expect(!!note1, "premise").to.equal(m >= count - 2);
                expect(boxes).to.have.length(note1 ? 12 : 16);
                const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[m][0] as VexFlowMeasure).getVFStave();
                const left: number = container.querySelector("svg").getBoundingClientRect().left + stave.getX();
                expect(boxes[0].left, `start of measure ${m + 1} at ${width} px`).to.be.greaterThan(note1?.getBoundingClientRect().right ?? left);
                expect(boxes[boxes.length - 1].right, `end of measure ${m + 1} at ${width} px`).to.be.lessThan(left + stave.getWidth());
                for (let i: number = 4; i < boxes.length; i += 4) {
                    expect(boxes[i].left, `sign ${i / 4 + 1} of measure ${m + 1} at ${width} px`).to.be.greaterThan(boxes[i - 1].right);
                }
            }
        }
    });

    it.each([["quarter", 4], ["eighth", 8]])("keeps the signs of beats repeated each %s apart and before the barline on a narrow page", async (type, count) => {
        container.style.width = "320px";
        const key: string = "<attributes><key><fifths>5</fifths></key></attributes>";
        await render(score([[key + beatRepeat("start", 'slashes="4" use-dots="yes"', `<slash-type>${type}</slash-type>`) + forward(16)]]));
        const boxes: DOMRect[] = Array.from(group(0).querySelectorAll(".vf-slashes path"), path => path.getBoundingClientRect());
        const signs: DOMRect[][] = Array.from({ length: count }, (_, i) => boxes.slice(i * 6, i * 6 + 6)); // four slashes and two dots
        expect(boxes).to.have.length(count * 6);
        for (let i: number = 1; i < count; i++) {
            expect(signs[i][0].left).to.be.greaterThan(Math.max(...signs[i - 1].map(box => box.right)));
        }
        const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[0][0] as VexFlowMeasure).getVFStave();
        const barline: number = container.querySelector("svg").getBoundingClientRect().left + stave.getX() + stave.getWidth();
        expect(Math.max(...boxes.map(box => box.right))).to.be.lessThan(barline);
    });

    it("makes no room for the signs of repeated beats at a note of an <except-voice>", async () => {
        const distances: number[] = [];
        for (const voice2 of ["", backup + note("C4", 16, { voice: 2 })]) {
            await render(score([[beatRepeat("start", 'slashes="4"', "<slash-type>quarter</slash-type><except-voice>2</except-voice>") +
                note("C5").repeat(2) + beatRepeat("stop") + note("C5").repeat(2) + voice2]]));
            distances.push(slashes(0)[4] - slashes(0)[0]);
        }
        expect(distances[1]).to.be.closeTo(distances[0], 10);
    });

    it("keeps the signs of beat repeats that follow each other apart on a narrow page, over notes", async () => {
        container.style.width = "330px";
        const repeatedBeat: string = beatRepeat("start", 'slashes="4"') + note("C5") + beatRepeat("stop");
        await render(score([["<attributes><key><fifths>5</fifths></key></attributes>" + repeatedBeat.repeat(4)]]));
        const boxes: DOMRect[] = Array.from(group(0).querySelectorAll(".vf-slashes path"), path => path.getBoundingClientRect());
        expect(boxes).to.have.length(16);
        for (let i: number = 4; i < 16; i += 4) {
            expect(boxes[i].left, `sign ${i / 4 + 1}`).to.be.at.least(boxes[i - 1].right);
        }
    });

    it("keeps the signs of repeated beats between notes before the barline on a narrow page", async () => {
        const noteAndRepeat: string = note("B4") + beatRepeat("start", 'slashes="4"') + note("B4") + beatRepeat("stop");
        for (const width of [320, 350, 400]) {
            container.style.width = `${width}px`;
            await render(score([["<attributes><key><fifths>5</fifths></key></attributes>" + noteAndRepeat.repeat(2)]]));
            const stave: Vex.Flow.Stave = (osmd.GraphicSheet.MeasureList[0][0] as VexFlowMeasure).getVFStave();
            const barline: number = container.querySelector("svg").getBoundingClientRect().left + stave.getX() + stave.getWidth();
            const boxes: DOMRect[] = Array.from(group(0).querySelectorAll(".vf-slashes path"), path => path.getBoundingClientRect());
            expect(boxes).to.have.length(8);
            expect(boxes[3].right, `first sign at ${width} px`).to.be.at.most(heads(0)[1]);
            expect(boxes[7].right, `second sign at ${width} px`).to.be.lessThan(barline);
        }
    });

    it.each([["a note", note("C5")], ["a <forward>", forward(4)]])("makes room for a repeated beat before the notes after it, over %s", async (_, beat) => {
        const measure: string = beatRepeat("start", 'slashes="4"') + beat + beatRepeat("stop") + sixteenths.repeat(3);
        const count: number = 6;
        await osmd.load(score([[fourQuarters, ...Array(count).fill(measure)]]));
        for (let width: number = 700; width <= 1500; width += 100) {
            container.style.width = `${width}px`;
            osmd.render();
            for (let m: number = 1; m <= count; m++) {
                const signEnd: number = Math.max(...Array.from(group(m).querySelectorAll(".vf-slashes path")).map(path => path.getBoundingClientRect().right));
                expect(heads(m)).to.have.length(12);
                expect(signEnd, `measure ${m + 1} at ${width} px`).to.be.lessThan(heads(m)[0]);
            }
        }
    });

    it("makes room for different signs of repeated beats next to each other", async () => {
        const measure: string = beatRepeat("start", 'slashes="4"') + forward(4) + beatRepeat("stop") + beatRepeat("start", 'slashes="3"') +
            forward(4) + beatRepeat("stop") + sixteenths.repeat(2);
        const count: number = 6;
        await osmd.load(score([[fourQuarters, ...Array(count).fill(measure)]]));
        for (let width: number = 700; width <= 1500; width += 100) {
            container.style.width = `${width}px`;
            osmd.render();
            for (let m: number = 1; m <= count; m++) {
                const boxes: DOMRect[] = Array.from(group(m).querySelectorAll(".vf-slashes path")).map(path => path.getBoundingClientRect());
                expect(boxes).to.have.length(7);
                expect(boxes[4].left, `second sign of measure ${m + 1} at ${width} px`).to.be.greaterThan(boxes[3].right);
                expect(boxes[6].right, `end of the second sign of measure ${m + 1} at ${width} px`).to.be.lessThan(heads(m)[0]);
            }
        }
    });

    it.each([["quarters", note("C5")], ["<forward>s", forward(4)]])("places chord symbols over repeated beats of %s", async (_, beat) => {
        for (const slashCount of [1, 2, 4]) {
            const beats: string = "CDG".split("").map(root => chord(root) + beat).join("");
            await render(score([[fourQuarters, beatRepeat("start", `slashes="${slashCount}"`) + beats + chord("A") + beat,
                beats + beatRepeat("stop") + chord("A") + note("C5")]]));
            const signs: number[] = [1, 2].flatMap(m => slashes(m).filter((_x, i) => i % slashCount === 0));
            expect(signs).to.have.length(7);
            signs.forEach((x, i) => expect(chordSymbols()[i], `chord symbol ${i + 1} over ${slashCount} slashes`).to.be.closeTo(x, 10));
        }
    });

    it("keeps the notes of another staff evenly spaced beside repeated beats", async () => {
        await render(score([[beatRepeat("start", 'slashes="4"') + fourQuarters], [sixteenths.repeat(4)]]));
        const gaps: number[] = heads(0, 1).slice(1).map((x, i) => x - heads(0, 1)[i]);
        expect(Math.max(...gaps) - Math.min(...gaps), `gaps ${gaps}`).to.be.lessThan(3);
    });

    it("keeps a wide sign apart from the narrow ones of the beats after it", async () => {
        const measure: string = beatRepeat("start", 'slashes="4"') + forward(4) + beatRepeat("stop") + beatRepeat("start") + forward(12) + beatRepeat("stop");
        await osmd.load(score([Array(4).fill(measure), Array(4).fill(note("C5", 8) + sixteenths.repeat(2))]));
        for (let width: number = 700; width <= 1500; width += 100) {
            container.style.width = `${width}px`;
            osmd.render();
            for (let m: number = 0; m < 4; m++) {
                const boxes: DOMRect[] = Array.from(group(m).querySelectorAll(".vf-slashes path")).map(path => path.getBoundingClientRect());
                expect(boxes).to.have.length(7);
                for (const i of [4, 5, 6]) {
                    expect(boxes[i].left, `beat ${i - 2} of measure ${m + 1} at ${width} px`).to.be.greaterThan(boxes[i - 1].right);
                }
            }
        }
    });

    it("keeps the voices of <except-voice> beside beat repeats", async () => {
        await render(score([[beatRepeat("start", 'slashes="2"', "<slash-type>quarter</slash-type><except-voice>2</except-voice>") +
            fourQuarters + backup + note("C4", 16, { voice: 2 })]]));
        expect(slashCounts()).to.deep.equal([8]);
        expect(heads(0)).to.have.length(1);
    });

    it.each([["before", stop + beatRepeat("start", 'slashes="2"')], ["after", beatRepeat("start", 'slashes="2"') + stop]
    ])("changes from slashes to beat repeats with the stop %s the start", async (_, change) => {
        await render(score([[start + fourQuarters, change + fourQuarters, fourQuarters, beatRepeat("stop") + stems + fourQuarters]]));
        expect(slashCounts()).to.deep.equal([4, 8, 8, 0]);
        expect(heads(3)).to.have.length(4);
    });

    // --- colors and backends ---

    it.each([["black by default", {}, "#000000"], ["white in dark mode", { darkMode: true }, "#FFFFFF"],
        ["in the default color of the music", { defaultColorMusic: "#118833" }, "#118833"],
        ["in the default color of noteheads", { defaultColorNotehead: "#118833" }, "#118833"],
    ])("draws the slashes %s", async (_, options: IOSMDOptions, color: string) => {
        osmd.setOptions(options);
        await render(score([[start]]));
        const path: Element = group(0).querySelector(".vf-slashes path");
        expect(getComputedStyle(path).fill).to.equal(`rgb(${[1, 3, 5].map(i => parseInt(color.substring(i, i + 2), 16)).join(", ")})`);
    });

    it("draws the slashes with the canvas backend", async () => {
        osmd.setOptions({ backend: "canvas" });
        const pixels: () => string = () => container.querySelector("canvas").toDataURL();
        await render(score([["", forward(16)]]));
        const empty: string = pixels();
        await render(score([["", start + forward(16)]]));
        // between the barlines and the second and third staff line, only slashes are drawn
        const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[1][0];
        const canvas: HTMLCanvasElement = container.querySelector("canvas");
        const scale: number = canvas.width / canvas.clientWidth * 10;
        const { x, y } = measure.PositionAndShape.AbsolutePosition;
        const left: number = x + 0.5;
        const right: number = x + measure.PositionAndShape.Size.width - 0.5;
        const pixelRow: Uint8ClampedArray = canvas.getContext("2d")
            .getImageData(Math.round(left * scale), Math.round((y + 1.5) * scale), Math.round((right - left) * scale), 1).data;
        const inked: boolean[] = [];
        for (let i: number = 0; i < pixelRow.length; i += 4) {
            inked.push(pixelRow[i + 3] > 128 && pixelRow[i] < 128);
        }
        expect(pixels() === empty, "differs from the empty measure").to.equal(false);
        expect(inked.filter((ink, i) => ink && !inked[i - 1]).length).to.equal(4);
    });

    // --- state ---

    it("draws the same when rendered again, and nothing of the last score after another load()", async () => {
        const image: () => string = () => container.innerHTML.replace(/vf-auto\d+/g, "");
        const slashed: string = score([[start + chord("C") + forward(8) + chord("G") + forward(8), note("C5", 16)]]); // no stop
        await render(slashed);
        const first: string = image();
        osmd.render();
        expect(image() === first, "rendered again").to.equal(true);
        await render(score([[fourQuarters, ""]]));
        expect(slashCounts()).to.deep.equal([0, 0]);
        await render(slashed);
        expect(image() === first, "loaded again").to.equal(true);
    });

    it("reads two scores with one MusicSheetReader independently", () => {
        const reader: MusicSheetReader = new MusicSheetReader();
        const read: (xml: string) => MusicSheet = (xml) => reader.createMusicSheet(
            new IXmlElement(TestUtils.getPartWiseElement(new DOMParser().parseFromString(xml, "text/xml"))), "");
        expect(read(score([[start, ""]])).SourceMeasures.map(measure => measure.SlashRegions.size)).to.deep.equal([1, 1]);
        const second: MusicSheet = read(score([[fourQuarters, fourQuarters]]));
        expect(second.SourceMeasures.slice(-2).map(measure => measure.SlashRegions.size)).to.deep.equal([0, 0]);
    });
});
