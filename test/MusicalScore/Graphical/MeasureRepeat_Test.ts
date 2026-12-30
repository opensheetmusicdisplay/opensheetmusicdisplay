import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";
import { GraphicalInstantaneousDynamicExpression } from "../../../src/MusicalScore/Graphical/GraphicalInstantaneousDynamicExpression";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { GraphicalSlur } from "../../../src/MusicalScore/Graphical/GraphicalSlur";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { Slur } from "../../../src/MusicalScore/VoiceData/Expressions/ContinuousExpressions/Slur";
import { Note } from "../../../src/MusicalScore/VoiceData/Note";

/**
 * EngravingRules.RenderMeasureRepeats (default true): draws a measure with a MusicXML measure-repeat
 * declaration as a one-, two- or four-measure repeat sign (simile) instead of its written-out notes. The
 * underlying notes, timestamps, measure widths, cursor and iterator are unaffected either way - only how
 * VexFlowMeasure.draw() draws a qualifying measure's own notes changes.
 */
describe("Measure repeat presentation", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = document.createElement("div");
        container.style.width = "1800px";
        document.body.appendChild(container);
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    /** The GraphicalMeasure for one SourceMeasure (by 0-based index) on one staff (by Staff.idInMusicSheet). */
    function findMeasure(instance: OpenSheetMusicDisplay, measureIndex: number, staffIndex: number): GraphicalMeasure {
        return instance.GraphicSheet.MeasureList[measureIndex].find(
            (measure: GraphicalMeasure): boolean => measure?.ParentStaff.idInMusicSheet === staffIndex);
    }

    it("draws one-measure repeats as signs with no notes by default, keeping the notes, timestamps, measure width and " +
        "an independent dynamic inside them unaffected, and draws the notes again when disabled", async () => {
        await osmd.load(TestUtils.getScore("test_measure_repeat_drums.musicxml"));
        osmd.render();
        const signsByDefault: number = container.querySelectorAll(".vf-measure-repeat").length;
        expect(signsByDefault, "default: signs are drawn").to.equal(3);
        const noteheadsByDefault: number = container.querySelectorAll(".vf-notehead").length;

        // measures 2 and 3 (0-based index 1, 2) are each their own one-measure repeat of measure 1's groove
        for (const measureNumber of [2, 3]) {
            const measure: GraphicalMeasure = findMeasure(osmd, measureNumber - 1, 0);
            expect(measure.NotesAreAbbreviated, `measure ${measureNumber} is abbreviated`).to.equal(true);
            const group: Element = container.querySelector(`#osmd-m${measureNumber - 1}-0`);
            expect(group, `measure ${measureNumber} is drawn`).to.not.equal(null);
            expect(group.querySelectorAll(".vf-measure-repeat").length, `measure ${measureNumber} draws one sign`).to.equal(1);
            expect(group.querySelectorAll(".vf-notehead").length, `measure ${measureNumber} draws no noteheads`).to.equal(0);
        }
        // the notes stay in the model with their timestamps: measure 2 keeps the same number of distinct
        //   timestamps (VerticalSourceStaffEntryContainers) as the groove it repeats in measure 1
        expect(osmd.Sheet.SourceMeasures[1].VerticalSourceStaffEntryContainers.length,
            "measure 2 keeps its timestamps").to.equal(osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers.length);
        // the "f" dynamic placed inside measure 2 (an independent, direction-based expression) is still drawn
        const staffLine: StaffLine = osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines[0];
        expect(staffLine.AbstractExpressions.some(
            (expression): boolean => expression instanceof GraphicalInstantaneousDynamicExpression),
            "the 'f' dynamic inside the repeated measure is still drawn (model)").to.equal(true);
        // ...and actually drawn to the SVG, not just present in the calculated model
        const dynamicTexts: Element[] = Array.from(container.querySelectorAll("text"))
            .filter((text: Element): boolean => text.textContent.trim() === "f");
        expect(dynamicTexts.length, "the 'f' dynamic inside the repeated measure is drawn to the SVG").to.equal(1);
        const widthWithSign: number = findMeasure(osmd, 1, 0).PositionAndShape.Size.width;

        osmd.EngravingRules.RenderMeasureRepeats = false;
        osmd.render();
        expect(container.querySelectorAll(".vf-measure-repeat").length, "disabled: no signs").to.equal(0);
        expect(container.querySelectorAll(".vf-notehead").length, "disabled: hidden notes return")
            .to.be.greaterThan(noteheadsByDefault);
        osmd.updateGraphic();
        osmd.render();
        expect(container.querySelectorAll(".vf-measure-repeat").length, "disabled after updateGraphic").to.equal(0);
        // the measure width is exactly what it is with the rule off, laid out anew by updateGraphic()
        expect(findMeasure(osmd, 1, 0).PositionAndShape.Size.width, "measure width unaffected").to.equal(widthWithSign);

        osmd.EngravingRules.RenderMeasureRepeats = true;
        osmd.render();
        expect(container.querySelectorAll(".vf-measure-repeat").length, "enabled again").to.equal(signsByDefault);
        expect(container.querySelectorAll(".vf-notehead").length, "enabled again: same noteheads").to.equal(noteheadsByDefault);
    });

    it("draws a two-measure repeat's sign and number on the middle barline, below the measure number", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(TestUtils.getScore("test_measure_repeat_drums.musicxml"));
        osmd.render();

        // measures 6 and 7 (0-based index 5, 6) form one two-measure unit; the sign is drawn once, on measure 7
        expect(findMeasure(osmd, 5, 0).NotesAreAbbreviated, "measure 6").to.equal(true);
        expect(findMeasure(osmd, 6, 0).NotesAreAbbreviated, "measure 7").to.equal(true);
        const measure6Group: Element = container.querySelector("#osmd-m5-0");
        const measure7Group: Element = container.querySelector("#osmd-m6-0");
        expect(measure6Group.querySelectorAll(".vf-measure-repeat").length, "measure 6 draws nothing itself").to.equal(0);
        expect(measure7Group.querySelectorAll(".vf-measure-repeat").length, "measure 7 draws the shared sign").to.equal(1);
        const twoMeasureSign: Element = measure7Group.querySelector(".vf-measure-repeat");

        // the sign is centered close to the barline between measure 6 and measure 7 (that barline is measure 7's own left edge)
        const signBox: DOMRect = twoMeasureSign.getBoundingClientRect();
        const barlineX: number = measure7Group.getBoundingClientRect().left;
        expect(Math.abs((signBox.left + signBox.right) / 2 - barlineX),
            "the sign is centered on the middle barline").to.be.lessThan(20);

        // the "2" is drawn above the staff: the two-measure sign's group reaches higher (smaller top) than a
        //   one-measure sign's group (measure 2's), which has no number and sits within the staff
        const oneMeasureSign: Element = container.querySelector("#osmd-m1-0 .vf-measure-repeat");
        expect(twoMeasureSign.getBoundingClientRect().top, "the '2' extends above a plain sign")
            .to.be.lessThan(oneMeasureSign.getBoundingClientRect().top);

        // the measure-number label at that same barline is drawn above the "2" (must not overlap it - this is
        //   the skyline integration in VexFlowMusicSheetCalculator.reserveSkylineForMeasureRepeats())
        const measureNumberLabel: Element = Array.from(container.querySelectorAll(".osmd-measure-number"))
            .find((label: Element): boolean => label.textContent.trim() === "7");
        expect(measureNumberLabel, "measure 7's number label is drawn").to.not.equal(undefined);
        // A plain "bottom <= top" (any gap at all, including a hair's-width one) is too fragile a margin for a
        //   regression test: removing the skyline reservation entirely only closes the (properly reserved) 10.6px
        //   gap down to a ~0.5px OVERLAP, which would still accidentally satisfy a bare "<=" check on some runs.
        //   Requiring a comfortable minimum gap instead makes the test reliably fail when the reservation breaks.
        const gap: number = twoMeasureSign.getBoundingClientRect().top - measureNumberLabel.getBoundingClientRect().bottom;
        expect(gap, "the measure number sits comfortably above the sign's number (skyline reservation)").to.be.at.least(5);
    });

    it("abbreviates only the left hand, and keeps the unit right after its own clef change written out", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(TestUtils.getScore("test_measure_repeat_piano_left_hand.musicxml"));
        osmd.render();

        // the right hand (staff 1) is never abbreviated
        for (let measureIndex: number = 0; measureIndex < 5; measureIndex++) {
            expect(findMeasure(osmd, measureIndex, 0).NotesAreAbbreviated, `right hand measure ${measureIndex + 1}`).to.equal(false);
        }
        // left hand (staff 2, global staff index 1): measure 1 has no declaration reaching it yet
        expect(findMeasure(osmd, 0, 1).NotesAreAbbreviated, "left hand measure 1").to.equal(false);
        // Measure 2 changes clef at its start, so its notes stay visible.
        const clefChangeMeasure: GraphicalMeasure = findMeasure(osmd, 1, 1);
        expect(clefChangeMeasure.NotesAreAbbreviated, "left hand measure 2 (clef change)").to.equal(false);
        expect(clefChangeMeasure.staffEntries.length, "left hand measure 2 keeps its notes").to.be.greaterThan(0);
        // measures 3 and 4: a fresh one-measure repeat, now that the clef has settled
        expect(findMeasure(osmd, 2, 1).NotesAreAbbreviated, "left hand measure 3").to.equal(true);
        expect(findMeasure(osmd, 3, 1).NotesAreAbbreviated, "left hand measure 4").to.equal(true);
        // measure 5 declares the stop and is written out again
        expect(findMeasure(osmd, 4, 1).NotesAreAbbreviated, "left hand measure 5").to.equal(false);
    });

    it("puts both dots in the spaces next to the middle line, close to one, two or four slashes, and draws at most " +
        "four slashes", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        for (const lines of [5, 1]) {
            // 20000: a malformed exporter value, which must not draw an unbounded number of slashes or an absurdly
            //   wide sign (see VexFlowMeasureRepeat's constructor clamp)
            for (const slashes of [1, 2, 4, 20000]) {
                await osmd.load(`<?xml version="1.0"?><score-partwise version="4.0">
                    <part-list><score-part id="P1"><part-name>Violin</part-name></score-part></part-list><part id="P1">
                    <measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
                    <clef><sign>G</sign><line>2</line></clef><staff-details><staff-lines>${lines}</staff-lines></staff-details>
                    </attributes><note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note></measure>
                    <measure number="2"><attributes><measure-style><measure-repeat type="start" slashes="${slashes}">1</measure-repeat>
                    </measure-style></attributes><note><pitch><step>C</step><octave>5</octave></pitch>
                    <duration>4</duration><type>whole</type></note></measure></part></score-partwise>`);
                osmd.render();
                const measure: VexFlowMeasure = findMeasure(osmd, 1, 0) as VexFlowMeasure;
                const spacing: number = measure.getVFStave().getSpacingBetweenLines();
                expect(measure.ParentStaff.StafflineCount).to.equal(lines);
                // A one-line stave shows only the middle of VexFlow's five line slots.
                const middleY: number = measure.getVFStave().getYForLine(2);
                const sign: Element = container.querySelector(".vf-measure-repeat");
                expect(sign, `${lines} lines, ${slashes} slashes`).to.not.equal(null);
                const shapes: SVGGraphicsElement[] = Array.from(sign.children) as SVGGraphicsElement[];
                const drawnSlashes: number = Math.min(slashes, 4);
                expect(shapes.length, `${lines} lines, ${slashes} slashes: slashes and dots`).to.equal(drawnSlashes + 2);
                const firstSlash: DOMRect = shapes[0].getBBox();
                const lastSlash: DOMRect = shapes[drawnSlashes - 1].getBBox();
                for (let dot: number = 0; dot < 2; dot++) {
                    const box: DOMRect = shapes[drawnSlashes + dot].getBBox();
                    expect(box.y + box.height / 2, "dot center in the adjacent space")
                        .to.be.closeTo(middleY + (dot === 0 ? -0.5 : 0.5) * spacing, 0.01);
                    expect(box.height, "dot fits between the staff lines").to.be.lessThan(spacing);
                    expect(box.x + box.width / 2, "dot close to the slashes")
                        .to.be.within(firstSlash.x, lastSlash.x + lastSlash.width);
                }
            }
        }
    });

    it("decides by the current draw range which measures a re-render abbreviates, instead of trusting a stale " +
        "ParentStaffLine of an earlier, wider render (drawUpToMeasureNumber, drawFromMeasureNumber)", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(TestUtils.getScore("test_measure_repeat_drums.musicxml"));
        osmd.render(); // full render: measures 2 and 3 (0-based index 1, 2) are each independently abbreviated
        expect(findMeasure(osmd, 1, 0).NotesAreAbbreviated, "first render: measure 2 is abbreviated").to.equal(true);
        expect(findMeasure(osmd, 2, 0).NotesAreAbbreviated, "first render: measure 3 is abbreviated").to.equal(true);

        osmd.setOptions({ drawUpToMeasureNumber: 2 });
        osmd.render(); // re-render on the SAME instance, now only drawing measures 1-2 - measure 3's own
                       //   GraphicalMeasure instance (reused, not recreated) still carries a ParentStaffLine
                       //   value from the FIRST render, even though it isn't part of the draw range at all now.
        expect(container.querySelectorAll(".vf-measure-repeat").length, "only measure 2's sign is drawn now").to.equal(1);
        expect(findMeasure(osmd, 2, 0).NotesAreAbbreviated,
            "re-render: measure 3 no longer reports abbreviated").to.equal(false);

        osmd.setOptions({ drawFromMeasureNumber: 2 });
        osmd.render(); // re-render, now drawing only measure 2 - its reference (measure 1) is no longer part of the
                       //   draw range, even though its GraphicalMeasure instance still carries a ParentStaffLine
                       //   value from the render before.
        expect(findMeasure(osmd, 1, 0).NotesAreAbbreviated, "re-render from measure 2: measure 2 stays written out").to.equal(false);
    });
});

describe("Measure repeat presentation: edge cases", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    const xmlParser: DOMParser = new DOMParser();

    beforeEach(() => {
        container = document.createElement("div");
        container.style.width = "1800px";
        document.body.appendChild(container);
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    /** The GraphicalMeasure for one SourceMeasure (by 0-based index) on one staff (by Staff.idInMusicSheet). */
    function findMeasure(instance: OpenSheetMusicDisplay, measureIndex: number, staffIndex: number): GraphicalMeasure {
        return instance.GraphicSheet.MeasureList[measureIndex].find(
            (measure: GraphicalMeasure): boolean => measure?.ParentStaff.idInMusicSheet === staffIndex);
    }

    /** Parses a MusicXML string into the Document osmd.load() expects, the same way TestUtils.getScore() hands
     *  back a pre-parsed fixture file's Document. */
    function parseXml(xml: string): Document {
        return xmlParser.parseFromString(xml, "text/xml");
    }

    it("keeps the measure of an unattached-end slur written out, at its last or an earlier note", async () => {
        const slur: string = '<notations><slur number="1" type="start"/><slur number="1" type="stop"/></notations>';
        for (const atEnd of [true, false]) {
            await osmd.load(parseXml(`<?xml version="1.0"?><score-partwise version="4.0">
                <part-list><score-part id="P1"><part-name>Violin</part-name></score-part></part-list><part id="P1">
                <measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
                <clef><sign>G</sign><line>2</line></clef></attributes>
                <note><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><type>half</type></note>
                <note><pitch><step>E</step><octave>5</octave></pitch><duration>2</duration><type>half</type></note></measure>
                <measure number="2"><attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
                <note><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><type>half</type>${atEnd ? "" : slur}</note>
                <note><pitch><step>E</step><octave>5</octave></pitch><duration>2</duration><type>half</type>${atEnd ? slur : ""}</note></measure>
                <measure number="3">
                <note><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><type>half</type></note>
                <note><pitch><step>E</step><octave>5</octave></pitch><duration>2</duration><type>half</type></note></measure>
                </part></score-partwise>`));
            osmd.EngravingRules.RenderMeasureRepeats = true;
            for (const rebuild of [false, true]) {
                const variant: string = `${atEnd ? "last" : "earlier"} note${rebuild ? ", after updateGraphic()" : ""}`;
                if (rebuild) {
                    osmd.updateGraphic();
                }
                osmd.render();
                const measure: GraphicalMeasure = findMeasure(osmd, 1, 0);
                expect(measure.NotesAreAbbreviated, `${variant}: the slur's unit keeps its notes`).to.equal(false);
                expect(container.querySelectorAll("#osmd-m1-0 .vf-notehead").length, `${variant}: noteheads`).to.equal(2);
                expect(findMeasure(osmd, 2, 0).NotesAreAbbreviated, `${variant}: the next plain unit still abbreviates`).to.equal(true);
                const sourceSlur: Slur = measure.staffEntries[atEnd ? 1 : 0].graphicalVoiceEntries[0].notes[0].sourceNote.NoteSlurs[0];
                expect(sourceSlur.HasUnattachedEnd, `${variant}: the source slur is preserved`).to.equal(true);
                expect(sourceSlur.EndNote === undefined, `${variant}: the source slur has no end note`).to.equal(true);
                const drawnSlurs: GraphicalSlur[] = measure.ParentStaffLine.GraphicalSlurs;
                expect(drawnSlurs.length, `${variant}: only a slur from the final entry is drawn`).to.equal(atEnd ? 1 : 0);
                if (atEnd) {
                    const path: string = (drawnSlurs[0].SVGElement as SVGGElement).querySelector("path").getAttribute("d");
                    expect(path, `${variant}: slur path`).to.not.match(/NaN|undefined/);
                    const barlineX: number = measure.PositionAndShape.RelativePosition.x + measure.PositionAndShape.Size.width;
                    expect(drawnSlurs[0].bezierEndPt.x, `${variant}: slur end`)
                        .to.be.within(barlineX - measure.endInstructionsWidth - 0.001, barlineX);
                }
            }
        }
    });

    it("abbreviates nested tuplets with the outer tuplet inside the unit, and preserves them with the outer tuplet " +
        "crossing the unit", async () => {
        for (const crosses of [true, false]) {
            const outerNote: (type: string) => string = (type: string): string => `
                <note><pitch><step>C</step><octave>5</octave></pitch><duration>18</duration><type>half</type><dot/>
                <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>
                <notations><tuplet number="1" type="${type}" bracket="yes"/></notations></note>`;
            const innerNotes: string = ["D", "E", "F"].map((step: string, index: number): string => `
                <note><pitch><step>${step}</step><octave>5</octave></pitch><duration>6</duration><type>quarter</type><dot/>
                <time-modification><actual-notes>9</actual-notes><normal-notes>4</normal-notes></time-modification>
                ${index === 1 ? "" : `<notations><tuplet number="2" type="${index === 0 ? "start" : "stop"}" bracket="yes">
                <tuplet-actual><tuplet-number>3</tuplet-number><tuplet-type>quarter</tuplet-type><tuplet-dot/></tuplet-actual>
                </tuplet></notations>`}</note>`).join("");
            const contained: string = outerNote("start") + innerNotes + outerNote("stop");
            await osmd.load(parseXml(`<?xml version="1.0"?><score-partwise version="4.0">
                <part-list><score-part id="P1"><part-name>Violin</part-name></score-part></part-list><part id="P1">
                <measure number="1"><attributes><divisions>9</divisions>
                <time><beats>${crosses ? 2 : 6}</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>
                </attributes>${crosses ? outerNote("start") : contained}</measure>
                <measure number="2"><attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
                ${crosses ? innerNotes : contained}</measure>
                <measure number="3"><attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
                ${crosses ? outerNote("stop") : `<note><pitch><step>C</step><octave>5</octave></pitch>
                <duration>54</duration><type>whole</type><dot/></note>`}</measure></part></score-partwise>`));
            for (const rebuild of [false, true]) {
                const variant: string = `outer tuplet ${crosses ? "crossing" : "inside"} the unit${rebuild ? ", after updateGraphic()" : ""}`;
                if (rebuild) {
                    osmd.updateGraphic();
                }
                osmd.render();
                const measure: GraphicalMeasure = findMeasure(osmd, 1, 0);
                const note: Note = measure.staffEntries[crosses ? 0 : 1].graphicalVoiceEntries[0].notes[0].sourceNote;
                expect(note.NoteTuplets.length, `${variant}: the reader keeps both enclosing tuplets`).to.equal(2);
                const outside: (other: Note) => boolean = (other: Note): boolean => other.SourceMeasure !== osmd.Sheet.SourceMeasures[1];
                expect(note.NoteTuplet.Notes.some((group: Note[]): boolean => group.some(outside)),
                    `${variant}: the inner tuplet stays inside`).to.equal(false);
                expect(note.NoteTuplets.some((tuplet): boolean => tuplet.Notes.some((group: Note[]): boolean => group.some(outside))),
                    `${variant}: only the crossing case has notes outside the unit`).to.equal(crosses);
                expect(measure.NotesAreAbbreviated, `${variant}: abbreviated`).to.equal(!crosses);
                expect(container.querySelectorAll("#osmd-m1-0 .vf-notehead").length, `${variant}: noteheads`).to.equal(crosses ? 3 : 0);
                expect(container.querySelectorAll("#osmd-m1-0 .vf-measure-repeat").length, `${variant}: signs`)
                    .to.equal(crosses ? 0 : 1);
            }
        }
    });

    const wavyLineXml: string = `<?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
        <score-partwise version="3.1">
          <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
          <part id="P1">
            <!-- m1: pattern P, referenced by m2's one-measure repeat (used by the full-piece test). -->
            <measure number="1">
              <attributes>
                <divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>4</beats><beat-type>4</beat-type></time>
                <clef><sign>G</sign><line>2</line></clef>
              </attributes>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m2: a one-measure repeat of m1's pattern P. An unclosed wavy line declared later, in m5, must still
                 block this from being abbreviated: it is drawn (by calculateSingleWavyLine()) starting from the FIRST
                 RENDERED measure of the staff, not from m5 itself, so it stretches back over m2 too. -->
            <measure number="2">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m3: the presentation ends here and a second, independent pattern Q begins - referenced by m4's own
                 one-measure repeat. Used by the drawFromMeasureNumber test (draw range starts here), so the reference
                 for m4 stays inside the draw range regardless (see EngravingRules.MinMeasureToDrawIndex). -->
            <measure number="3">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m4: a one-measure repeat of m3's pattern Q. Also must stay blocked by m5's unclosed wavy line, even
                 when the draw range starts at m3 (so the wavy line, once drawn, starts at m3 - the render's first
                 measure - rather than at m5 where it's declared, and so still reaches over m4). -->
            <measure number="4">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m5: an unclosed wavy line (trill) starts here and never stops. -->
            <measure number="5">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type>
                <notations><ornaments><trill-mark/><wavy-line type="start" number="1"/></ornaments></notations>
              </note>
              <barline location="right"><bar-style>light-heavy</bar-style></barline>
            </measure>
          </part>
        </score-partwise>`;

    const crossStaffSlurXml: string = `<?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
        <score-partwise version="3.1">
          <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
          <part id="P1">
            <!-- m1: right hand (staff 1) plays a written-out melody throughout. Left hand (staff 2) plays a
                 broken-chord pattern P, establishing it for m2's candidate repeat. -->
            <measure number="1">
              <attributes>
                <divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>4</beats><beat-type>4</beat-type></time>
                <staves>2</staves>
                <clef number="1"><sign>G</sign><line>2</line></clef>
                <clef number="2"><sign>F</sign><line>4</line></clef>
              </attributes>
              <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <note><pitch><step>D</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <note><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <note><pitch><step>F</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <backup><duration>4</duration></backup>
              <note><pitch><step>C</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>E</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>G</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
            </measure>
            <!-- m2: left hand repeats pattern P (measure-style start on staff 2) - normally a valid one-measure repeat.
                 But its very first note also ends a slur that STARTS on the right hand's first note in this same
                 measure: a real, visible cross-staff connection reaching into this candidate unit. Per the design
                 contract (same measure AND same staff, not just same measure), this must block the left hand's
                 abbreviation here - the right hand's own measure is never abbreviated regardless, so this connection
                 stays genuinely visible and must not be silently treated as "inside" the left hand's unit. -->
            <measure number="2">
              <attributes><measure-style number="2"><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>G</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff>
                <notations><slur number="1" type="start"/></notations>
              </note>
              <note><pitch><step>A</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <note><pitch><step>B</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <note><pitch><step>C</step><octave>6</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
              <backup><duration>4</duration></backup>
              <note><pitch><step>C</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff>
                <notations><slur number="1" type="stop"/></notations>
              </note>
              <note><pitch><step>E</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>G</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
            </measure>
            <!-- m3: presentation ends; both hands written out normally. -->
            <measure number="3">
              <attributes><measure-style number="2"><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
              <backup><duration>4</duration></backup>
              <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>
            </measure>
            <!-- m4: left hand establishes a fresh, unrelated pattern Q (no cross-staff connections at all). -->
            <measure number="4">
              <note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
              <backup><duration>4</duration></backup>
              <note><pitch><step>D</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>F</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
            </measure>
            <!-- m5: left hand repeats pattern Q - a normal, uncomplicated one-measure repeat with no cross-staff
                 connections. Must still be abbreviated normally: the staff-aware fix above must not become overly
                 conservative and block a genuinely eligible unit. -->
            <measure number="5">
              <attributes><measure-style number="2"><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>E</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
              <backup><duration>4</duration></backup>
              <note><pitch><step>D</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>F</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
            </measure>
            <!-- m6: presentation ends, both hands close on a written-out final measure. -->
            <measure number="6">
              <attributes><measure-style number="2"><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
              <backup><duration>4</duration></backup>
              <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>
              <barline location="right"><bar-style>light-heavy</bar-style></barline>
            </measure>
          </part>
        </score-partwise>`;

    const clefChangeXml: string = `<?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
        <score-partwise version="3.1">
          <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
          <part id="P1">
            <!-- m1-m2: pattern P (two measures), treble clef - the reference for m3-m4's candidate two-measure unit. -->
            <measure number="1">
              <attributes>
                <divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>4</beats><beat-type>4</beat-type></time>
                <clef><sign>G</sign><line>2</line></clef>
              </attributes>
              <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <measure number="2">
              <note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m3-m4: a candidate two-measure repeat of P (declared here). The clef changes to bass clef right at the
                 middle barline - i.e. at the very start of m4 - which OSMD records on m3's own LastInstructionsStaffEntries
                 (a clef change declared at the start of a later measure is shown ahead of time at the end of the
                 previous one), not on m4's FirstInstructionsStaffEntries. This must still block the whole unit: the
                 bass clef is a real, visible change that the sign would otherwise draw over. -->
            <measure number="3">
              <attributes><measure-style><measure-repeat type="start">2</measure-repeat></measure-style></attributes>
              <note><pitch><step>E</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <measure number="4">
              <attributes><clef><sign>F</sign><line>4</line></clef></attributes>
              <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m5: presentation ends, written out normally in the new (bass) clef. -->
            <measure number="5">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>D</step><octave>3</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m6: a fresh pattern R (bass clef), referenced by m7's candidate one-measure repeat. -->
            <measure number="6">
              <note><pitch><step>E</step><octave>3</octave></pitch><duration>2</duration><voice>1</voice><type>half</type></note>
              <note><pitch><step>F</step><octave>3</octave></pitch><duration>2</duration><voice>1</voice><type>half</type></note>
            </measure>
            <!-- m7: a candidate one-measure repeat of R (declared here), but the clef changes back to treble literally
                 in the MIDDLE of this same measure (after the first half note, not at a barline) - OSMD records this
                 directly on the staff entry at that timestamp, not via First/LastInstructionsStaffEntries at all. Left
                 undetected, this measure's notes (and the clef change itself) would be hidden along with the sign, and
                 anything read after it would be misinterpreted under the wrong clef context. -->
            <measure number="7">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>E</step><octave>3</octave></pitch><duration>2</duration><voice>1</voice><type>half</type></note>
              <attributes><clef><sign>G</sign><line>2</line></clef></attributes>
              <note><pitch><step>F</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>half</type></note>
            </measure>
            <!-- m8: presentation ends, written out normally in treble clef again. -->
            <measure number="8">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
              <barline location="right"><bar-style>light-heavy</bar-style></barline>
            </measure>
          </part>
        </score-partwise>`;

    const lyricExtenderXml: string = `<?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
        <score-partwise version="3.1">
          <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
          <part id="P1">
            <!-- m1: pattern P (no lyric), referenced by m2's plain one-measure repeat. -->
            <measure number="1">
              <attributes>
                <divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>4</beats><beat-type>4</beat-type></time>
                <clef><sign>G</sign><line>2</line></clef>
              </attributes>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m2: a plain one-measure repeat of P, with no lyrics involved anywhere - must still be abbreviated
                 normally (the extender check below must not become overly conservative). -->
            <measure number="2">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m3: presentation ends; a fresh pattern Q begins, ending on a lyric syllable with an extender/melisma
                 line (<extend/>) that keeps going - referenced by m4's own candidate repeat. -->
            <measure number="3">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type>
                <lyric number="1"><syllabic>single</syllabic><text>ah</text><extend/></lyric>
              </note>
            </measure>
            <!-- m4: a candidate one-measure repeat of Q. The extender line from m3's last lyric syllable would
                 otherwise keep going and end visibly at this measure's now-hidden note instead of wherever it should
                 actually resolve - this must block the unit, even though m4 has no lyric of its own. -->
            <measure number="4">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m5: presentation ends, written out normally. -->
            <measure number="5">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
              <barline location="right"><bar-style>light-heavy</bar-style></barline>
            </measure>
          </part>
        </score-partwise>`;

    /** For the "further back" incoming-extender test: the extender's own lyric is TWO measures before the unit,
     *  separated by a plain, lyric-less, non-rest gap measure - calculateLyricExtend() itself isn't bounded to
     *  scanning just one measure ahead, so the unit-eligibility check mustn't be either. */
    const lyricExtenderFurtherBackXml: string = `<?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
        <score-partwise version="3.1">
          <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
          <part id="P1">
            <!-- m1: pattern P (no lyric), referenced by m2's plain one-measure repeat (sanity check: still abbreviates). -->
            <measure number="1">
              <attributes>
                <divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>4</beats><beat-type>4</beat-type></time>
                <clef><sign>G</sign><line>2</line></clef>
              </attributes>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <measure number="2">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m3: presentation ends; "ah" starts an extender/melisma line here, TWO measures before the eventual unit. -->
            <measure number="3">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type>
                <lyric number="1"><syllabic>single</syllabic><text>ah</text><extend/></lyric>
              </note>
            </measure>
            <!-- m4: a plain gap measure - no lyrics, no rest, and no measure-repeat declaration of its own. The
                 extender from m3 keeps running through it (calculateLyricExtend() only stops at a rest or a newer
                 lyric syllable, not at a fixed number of measures). -->
            <measure number="4">
              <note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m5: a candidate one-measure repeat of m4. Must stay written out: the "ah" extender from m3, two
                 measures back, is still running by the time it reaches here. -->
            <measure number="5">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
            </measure>
            <!-- m6: presentation ends; "lu" closes the word, written out normally. -->
            <measure number="6">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type>
                <lyric number="1"><syllabic>single</syllabic><text>lu</text></lyric>
              </note>
              <barline location="right"><bar-style>light-heavy</bar-style></barline>
            </measure>
          </part>
        </score-partwise>`;

    const hiddenSlurXml: string = `<?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
        <score-partwise version="3.1">
          <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
          <part id="P1">
            <!-- m1: pattern P (two half notes, no slur), referenced by m2's candidate repeat. -->
            <measure number="1">
              <attributes>
                <divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>4</beats><beat-type>4</beat-type></time>
                <clef><sign>G</sign><line>2</line></clef>
              </attributes>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>half</type></note>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>half</type></note>
            </measure>
            <!-- m2: a candidate one-measure repeat of P. Its own two notes are connected by a slur entirely inside this
                 one measure - a genuinely hidden slur (both real endpoints inside the abbreviated unit), which must not
                 even be CONSTRUCTED (not just skipped at draw time), or its invisible curve would still pollute the
                 staffline's skyline/bottomline (see GraphicalSlur.calculateCurve()). -->
            <measure number="2">
              <attributes><measure-style><measure-repeat type="start">1</measure-repeat></measure-style></attributes>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>half</type>
                <notations><slur number="1" type="start"/></notations>
              </note>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>half</type>
                <notations><slur number="1" type="stop"/></notations>
              </note>
            </measure>
            <!-- m3: presentation ends, written out normally. -->
            <measure number="3">
              <attributes><measure-style><measure-repeat type="stop"/></measure-style></attributes>
              <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
              <barline location="right"><bar-style>light-heavy</bar-style></barline>
            </measure>
          </part>
        </score-partwise>`;

    it("keeps a one-measure repeat written out when an unclosed wavy line is declared later on the staff " +
        "(it is drawn from the first rendered measure, not from where it is declared), also under a narrower " +
        "drawFromMeasureNumber range", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(parseXml(wavyLineXml));
        osmd.render();
        // measure 2 (0-based index 1) would otherwise be a valid one-measure repeat of measure 1 - but the
        //   unclosed wavy line declared in measure 5 (after it) must still block it.
        expect(findMeasure(osmd, 1, 0).NotesAreAbbreviated, "measure 2 stays written out").to.equal(false);

        await osmd.load(parseXml(wavyLineXml));
        osmd.setOptions({ drawFromMeasureNumber: 3 });
        osmd.render();
        // measure 4 (0-based index 3) would otherwise be a valid one-measure repeat of measure 3 (its reference,
        //   measure 3, IS the render's own first drawn measure, so it isn't blocked by the separate
        //   reference-visibility check) - but the unclosed wavy line in measure 5 must still block it, since it
        //   is drawn starting from measure 3 (the first RENDERED measure of this draw range), reaching through it.
        expect(findMeasure(osmd, 3, 0).NotesAreAbbreviated, "drawn from measure 3: measure 4 stays written out").to.equal(false);
    });

    it("keeps a left-hand unit written out when a cross-staff slur reaches into it from the right hand, " +
        "but still abbreviates another left-hand unit",
        async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(parseXml(crossStaffSlurXml));
        osmd.render();
        // left hand (staff index 1): measure 2 (0-based index 1) has a cross-staff slur reaching in from the
        //   right hand - it must stay written out, even though it would otherwise be a valid one-measure repeat.
        expect(findMeasure(osmd, 1, 1).NotesAreAbbreviated, "left hand measure 2 (cross-staff slur)").to.equal(false);
        // the slur itself must still be drawn normally (not dangling, not vanished): both its real endpoints,
        //   on the now-written-out left hand and the never-abbreviated right hand, are visible. calculateSlurs()
        //   attaches a crossed slur to its START note's own staffline (staff 1, right hand, since the slur
        //   starts there in this fixture) - see calculateSlurs()'s staffLine-major loop.
        const staffLine: StaffLine = osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines[0];
        const crossStaffSlur: GraphicalSlur = staffLine.GraphicalSlurs.find((gSlur: GraphicalSlur): boolean => gSlur.slur.isCrossed());
        expect(crossStaffSlur, "the cross-staff slur is constructed").to.not.equal(undefined);
        expect(crossStaffSlur.SVGElement, "the cross-staff slur is actually drawn").to.not.equal(undefined);
        // left hand measure 5 (0-based index 4): a fresh, uncomplicated one-measure repeat with no cross-staff
        //   connections at all - must still be abbreviated normally (the staff-aware fix must not overreach).
        expect(findMeasure(osmd, 4, 1).NotesAreAbbreviated, "left hand measure 5 (no crossing)").to.equal(true);
    });

    it("keeps a two-measure unit written out when the clef changes at its own middle barline, and a one-measure " +
        "unit written out when the clef changes literally in the middle of the measure", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(parseXml(clefChangeXml));
        osmd.render();
        // measures 3-4 (0-based index 2, 3): a candidate two-measure unit where the clef changes right at the
        //   middle barline (the very start of measure 4, recorded on measure 3's own LastInstructionsStaffEntries,
        //   not measure 4's FirstInstructionsStaffEntries) - must stay written out.
        expect(findMeasure(osmd, 2, 0).NotesAreAbbreviated, "measure 3 (clef change at middle barline)").to.equal(false);
        expect(findMeasure(osmd, 3, 0).NotesAreAbbreviated, "measure 4 (clef change at middle barline)").to.equal(false);
        // measure 7 (0-based index 6): a candidate one-measure unit where the clef changes literally in the
        //   middle of the measure (not at a barline at all) - must also stay written out.
        expect(findMeasure(osmd, 6, 0).NotesAreAbbreviated, "measure 7 (mid-measure clef change)").to.equal(false);
    });

    it("keeps a unit written out when a lyric extender line arrives from the measure right before it, or started " +
        "further back, across a measure without lyrics (the stopping rule of calculateLyricExtend()), but still " +
        "abbreviates a plain unit with no lyrics involved at all", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(parseXml(lyricExtenderXml));
        osmd.render();
        expect(findMeasure(osmd, 1, 0).NotesAreAbbreviated, "measure 2 (no lyrics involved)").to.equal(true);
        expect(findMeasure(osmd, 3, 0).NotesAreAbbreviated, "measure 4 (incoming extender from measure 3)").to.equal(false);

        await osmd.load(parseXml(lyricExtenderFurtherBackXml));
        osmd.render();
        // measure 2 (index 1): a plain repeat, nothing lyric-related nearby - still abbreviates normally.
        expect(findMeasure(osmd, 1, 0).NotesAreAbbreviated, "further back: measure 2 (no lyrics nearby)").to.equal(true);
        // measure 5 (index 4): the "ah" extender from measure 3 runs through the plain gap measure 4 (no lyrics,
        //   no rest) and is still running when it reaches measure 5 - must stay written out.
        expect(findMeasure(osmd, 4, 0).NotesAreAbbreviated, "measure 5 (extender from two measures back)").to.equal(false);
    });

    it("does not create a slur that is entirely inside an abbreviated unit, so an invisible curve " +
        "does not change the skyline or bottom line", async () => {
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await osmd.load(parseXml(hiddenSlurXml));
        osmd.render();
        expect(findMeasure(osmd, 1, 0).NotesAreAbbreviated, "measure 2 is abbreviated").to.equal(true);
        const staffLine: StaffLine = osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines[0];
        expect(staffLine.GraphicalSlurs.length, "the hidden slur is never constructed").to.equal(0);
    });
});

/** Files may store the bars under a measure repeat as whole-bar rests. They are played, so they can't become part of a
 *  generated multiple rest measure (EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures). */
describe("Measure repeat presentation: repeated bars stored as rests", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = document.createElement("div");
        container.style.width = "1800px";
        document.body.appendChild(container);
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    const rest: string = "<note><rest measure=\"yes\"/><duration>4</duration></note>";
    const notes: string = "<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note>";
    function repeat(type: string, measures: number | string = ""): string {
        return `<attributes><measure-style><measure-repeat type="${type}">${measures}</measure-repeat></measure-style></attributes>`;
    }
    /** A repeat of a `measures`-bar pattern, stored as `count` whole-bar rests. */
    function repeated(measures: number, count: number = measures): string[] {
        return [repeat("start", measures) + rest, ...new Array(count - 1).fill(rest)];
    }
    const stop: string = repeat("stop");

    async function load(...parts: string[][]): Promise<void> {
        const xml: string = `<?xml version="1.0"?><score-partwise version="4.0"><part-list>
            ${parts.map((_, part): string => `<score-part id="P${part}"><part-name>Part ${part}</part-name></score-part>`).join("")}
            </part-list>${parts.map((partBars, part): string => `<part id="P${part}">${partBars.map((bar, index): string =>
                `<measure number="${index + 1}">${index === 0 ? `<attributes><divisions>1</divisions>
                <time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>` : ""
                }${bar}</measure>`).join("")}</part>`).join("")}</score-partwise>`;
        await osmd.load(new DOMParser().parseFromString(xml, "text/xml"));
        osmd.render();
    }

    /** One token per bar of a staff: "n" written notes, "r" a written bar of rest, "%" under a repeat sign,
     *  "R3" a multiple rest of 3 bars, followed by "_" for each further bar of it. */
    function bars(staffIndex: number = 0): string {
        return osmd.Sheet.SourceMeasures.map((sourceMeasure, index): string => {
            if (sourceMeasure.isReducedToMultiRest) {
                return sourceMeasure.multipleRestMeasureNumber > 1 ? "_" : `R${sourceMeasure.multipleRestMeasures}`;
            }
            const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[index].find(
                (candidate: GraphicalMeasure): boolean => candidate?.ParentStaff.idInMusicSheet === staffIndex);
            if (measure.NotesAreAbbreviated) {
                return "%";
            }
            return measure.staffEntries.every((entry): boolean => entry.sourceStaffEntry.hasOnlyRests) ? "r" : "n";
        }).join(" ");
    }

    function signs(): number {
        return container.querySelectorAll(".vf-measure-repeat").length;
    }

    /** Repeats of 1 (two in a row), 2 and 4 bars, each followed by three bars of rest, with two more before the first. */
    const allLengths: string[] = [
        notes, rest, rest, notes, ...repeated(1, 2), stop + rest, rest, rest,
        notes, notes, ...repeated(2), stop + rest, rest, rest,
        notes, notes, notes, notes, ...repeated(4), stop + rest, rest, rest, notes,
    ];
    const allLengthsDrawn: string = "n R2 _ n % % R3 _ _ n n % % R3 _ _ n n n n % % % % R3 _ _ n";

    it("draws signs for one-, two- and four-bar repeats, and merges the bars of rest around them", async () => {
        await load(allLengths);
        expect(bars()).to.equal(allLengthsDrawn);
        expect(signs()).to.equal(4);
        osmd.updateGraphic();
        osmd.render();
        expect(bars(), "after updateGraphic()").to.equal(allLengthsDrawn);
    });

    it("merges the bars as stored with RenderMeasureRepeats off, following a change of it in render()", async () => {
        const merged: string = "n R2 _ n R5 _ _ _ _ n n R5 _ _ _ _ n n n n R7 _ _ _ _ _ _ n";
        await load(allLengths);
        for (const enabled of [false, true, false]) {
            osmd.EngravingRules.RenderMeasureRepeats = enabled;
            osmd.render();
            expect(bars(), `enabled: ${enabled}`).to.equal(enabled ? allLengthsDrawn : merged);
            expect(signs(), `enabled: ${enabled}`).to.equal(enabled ? 4 : 0);
        }
    });

    it("keeps the bars of a pattern one by one, so that the sign referring to it is drawn", async () => {
        await load([rest, rest, notes, rest, rest, notes, ...repeated(4), stop + notes]);
        expect(bars()).to.equal("R2 _ n r r n % % % % n");
        expect(signs()).to.equal(1);

        // also when the file stores the repeated bars as notes: merged, the pattern's rests would leave the sign out
        await load([notes, rest, rest, repeat("start", 2) + notes, notes, stop + notes]);
        expect(bars(), "stored as notes").to.equal("n r r % % n");
        expect(signs(), "stored as notes").to.equal(1);
    });

    it("keeps the bars of a repeat in one of several staves, unless that instrument is hidden", async () => {
        const other: string[] = [rest, rest, rest, rest, rest, rest, rest, rest];
        const repeating: string[] = [rest, rest, notes, ...repeated(1, 2), stop + rest, rest, rest];
        await load(other, repeating);
        const shown: string = "R2 _ r r r R3 _ _";
        expect(bars(0), "other staff").to.equal(shown);
        expect(bars(1), "repeating staff").to.equal("R2 _ n % % R3 _ _");
        expect(signs()).to.equal(2);

        osmd.Sheet.Instruments[1].Visible = false;
        osmd.render();
        expect(bars(0), "hidden").to.equal("R8 _ _ _ _ _ _ _");
        osmd.Sheet.Instruments[1].Visible = true;
        osmd.render();
        expect(bars(0), "shown again").to.equal(shown);
        expect(signs(), "shown again").to.equal(2);
    });

    it("ends a repeat with the next declaration, or with the piece", async () => {
        // a two-bar repeat straight after a one-bar repeat, without a stop between them, and none at the end
        await load([rest, rest, notes, notes, ...repeated(1, 2), ...repeated(2, 4)]);
        expect(bars()).to.equal("R2 _ n n % % % % % %");
        expect(signs()).to.equal(4);
    });

    it("keeps the bars of a repeat written out one by one where its sign can't be drawn", async () => {
        // over a system break
        await load([notes, notes, repeat("start", 2) + rest, "<print new-system=\"yes\"/>" + rest, stop + rest, rest, rest]);
        osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
        osmd.updateGraphic();
        osmd.render();
        expect(osmd.GraphicSheet.MusicPages[0].MusicSystems.length).to.equal(2);
        expect(bars(), "system break").to.equal("n n r r R3 _ _");

        // a unit cut short by the stop, after a complete one
        await load([notes, notes, notes, notes, ...repeated(4, 6), stop + rest, rest]);
        expect(bars(), "incomplete unit").to.equal("n n n n % % % % r r R2 _");

        // not even one complete unit, cut short by the stop or by the end of the piece: no sign refers to the bars before it
        await load([rest, rest, rest, rest, ...repeated(4, 2), stop + rest, rest]);
        expect(bars(), "cut short by the stop").to.equal("R4 _ _ _ r r R2 _");
        await load([rest, rest, rest, rest, ...repeated(4, 2)]);
        expect(bars(), "cut short by the end").to.equal("R4 _ _ _ r r");

        // less than one unit before the repeat: nothing to repeat, and the bars of rest before it still merge
        await load([rest, rest, ...repeated(4), stop + rest, rest]);
        expect(bars(), "no pattern").to.equal("R2 _ r r r r R2 _");

        // a clef change at the start of the unit
        await load([notes, repeat("start", 1) + "<attributes><clef><sign>F</sign><line>4</line></clef></attributes>" + rest,
            rest, stop + rest, rest]);
        expect(bars(), "clef change").to.equal("n r % R2 _");
    });

    it("ends a repeat at a declaration that the renderer takes for none, and merges the bars from there on", async () => {
        // an unsupported length (see InstrumentReader)
        await load([notes, notes, ...repeated(2), ...repeated(3), stop + rest, rest]);
        expect(bars(), "unsupported length").to.equal("n n % % R5 _ _ _ _");
        expect(signs(), "unsupported length").to.equal(1);

        // a stop and a new start in the same bar
        await load([notes, ...repeated(1, 2), stop + repeat("start", 1) + rest, rest, stop + rest]);
        expect(bars(), "stop and start").to.equal("n % % R3 _ _");
        expect(signs(), "stop and start").to.equal(2);
    });

    it("keeps the bars apart when the draw range starts or ends inside a repeat", async () => {
        await load([notes, notes, ...repeated(2, 4), stop + rest, rest, rest]);
        const full: string = "n n % % % % R3 _ _";
        expect(bars()).to.equal(full);
        // starting inside the first unit, and ending inside the second: the cut units stay written out
        osmd.setOptions({ drawFromMeasureNumber: 4 });
        osmd.render();
        expect(container.querySelector("#osmd-m3-0"), "first drawn bar").to.not.equal(null);
        // (the second unit too: its pattern begins before the draw range)
        expect(bars()).to.equal("n n r r r r R3 _ _");
        expect(signs()).to.equal(0);
        osmd.setOptions({ drawFromMeasureNumber: 1, drawUpToMeasureNumber: 5 });
        osmd.render();
        expect(signs()).to.equal(1);
        expect(bars().split(" ").slice(0, 6).join(" "), "up to bar 6").to.equal("n n % % r r");
        osmd.setOptions({ drawUpToMeasureNumber: 9 });
        osmd.render();
        expect(bars(), "full again").to.equal(full);
    });
});
