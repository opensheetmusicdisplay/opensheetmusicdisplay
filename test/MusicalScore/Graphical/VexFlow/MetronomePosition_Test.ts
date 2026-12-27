import {expect} from "vitest";
import {TestUtils} from "../../../Util/TestUtils";
import {OpenSheetMusicDisplay} from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import {InstantaneousTempoExpression} from "../../../../src/MusicalScore/VoiceData/Expressions/InstantaneousTempoExpression";
import {MultiTempoExpression} from "../../../../src/MusicalScore/VoiceData/Expressions/MultiTempoExpression";
import {MusicPartManagerIterator} from "../../../../src/MusicalScore/MusicParts/MusicPartManagerIterator";
import {StaffLine} from "../../../../src/MusicalScore/Graphical/StaffLine";
import {unitInPixels} from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowMusicSheetDrawer";

describe("Metronome position rendering", (): void => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach((): void => {
        div = TestUtils.getDivElement(document);
        div.style.width = "800px";
        osmd = TestUtils.createOpenSheetMusicDisplay(div);
    });

    afterEach((): void => {
        osmd.clear();
        div.remove();
    });

    function marks(): DOMRect[] {
        return Array.from(div.querySelectorAll<SVGGraphicsElement>(".vf-stavetempo"))
            .map((element: SVGGraphicsElement): DOMRect => inkBox(element));
    }

    /** The box of what is drawn: the paths and rects, and the glyphs of the texts. getBoundingClientRect() of an SVG text
     *  also covers the font's ascent and descent, which depend on the installed fonts: with the Linux fonts for times and
     *  Times New Roman, the box of the mark's " = 88" reached into the box of "Presto" below it, although the drawn mark
     *  ends 7 px above the drawn text. */
    function inkBox(element: SVGGraphicsElement): DOMRect {
        const boxes: DOMRect[] = Array.from(element.querySelectorAll<SVGGraphicsElement>("path, rect, text"))
            .concat(element.matches("path, rect, text") ? [element] : [])
            .map((part: SVGGraphicsElement): DOMRect => part instanceof SVGTextElement ? glyphBox(part) : part.getBoundingClientRect());
        const left: number = Math.min(...boxes.map((box: DOMRect): number => box.left));
        const top: number = Math.min(...boxes.map((box: DOMRect): number => box.top));
        const right: number = Math.max(...boxes.map((box: DOMRect): number => box.right));
        const bottom: number = Math.max(...boxes.map((box: DOMRect): number => box.bottom));
        return new DOMRect(left, top, right - left, bottom - top);
    }

    /** The box of a text's glyphs, measured on a canvas in the font the browser draws the text in. */
    function glyphBox(text: SVGTextElement): DOMRect {
        const style: CSSStyleDeclaration = getComputedStyle(text);
        const context: CanvasRenderingContext2D = document.createElement("canvas").getContext("2d");
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const metrics: TextMetrics = context.measureText(text.textContent);
        // x and y are the start of the baseline
        const start: DOMPoint = new DOMPoint(Number(text.getAttribute("x")), Number(text.getAttribute("y"))).matrixTransform(text.getScreenCTM());
        return new DOMRect(start.x - metrics.actualBoundingBoxLeft, start.y - metrics.actualBoundingBoxAscent,
            metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);
    }

    function separate(first: DOMRect, second: DOMRect): boolean {
        return first.right <= second.left || second.right <= first.left ||
            first.bottom <= second.top || second.bottom <= first.top;
    }

    function note(step: string, duration: number = 1, type: string = "quarter"): string {
        return `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${duration}</duration><type>${type}</type></note>`;
    }

    function mark(contents: string, offset: string = ""): string {
        return `<direction placement="above"><direction-type><metronome>${contents}</metronome></direction-type>${offset}</direction>`;
    }

    function bpm(value: number, type: string = "quarter", dots: string = ""): string {
        return mark(`<beat-unit>${type}</beat-unit>${dots}<per-minute>${value}</per-minute>`);
    }

    function score(content: string, secondPart: string = "", followingMeasures: string = ""): Document {
        const attributes: string = `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>G</sign><line>2</line></clef></attributes>`;
        return new DOMParser().parseFromString(`<score-partwise version="4.0">
          <part-list><score-part id="P1"><part-name>Flute</part-name></score-part>
            ${secondPart ? '<score-part id="P2"><part-name>Oboe</part-name></score-part>' : ""}
          </part-list>
          <part id="P1"><measure number="1">${attributes}${content}</measure>${followingMeasures}</part>
          ${secondPart ? `<part id="P2"><measure number="1">${attributes}${secondPart}</measure></part>` : ""}
        </score-partwise>`, "application/xml");
    }

    it("draws both marks at their beats and keeps them stable on rerender", async (): Promise<void> => {
        await osmd.load(TestUtils.getScore("test_metronome_positions.musicxml"));
        osmd.render();
        expect(marks().length).to.equal(2);
        expect(marks()[1].left).to.be.greaterThan(marks()[0].right);
        const notes: NodeListOf<SVGGraphicsElement> = div.querySelectorAll<SVGGraphicsElement>(".vf-stavenote");
        expect(Math.abs(marks()[1].left - notes[2].getBoundingClientRect().left)).to.be.lessThan(20);
        const positions: number[][] = marks().map((box: DOMRect): number[] => [box.left, box.top]);
        osmd.render();
        expect(marks().map((box: DOMRect): number[] => [box.left, box.top])).to.deep.equal(positions);
    });

    it("positions a lone mark between note onsets using its offset", async (): Promise<void> => {
        await osmd.load(score(note("C", 2, "half") +
            mark("<beat-unit>quarter</beat-unit><per-minute>96</per-minute>", "<offset>-1</offset>") +
            note("E") + note("F")));
        osmd.render();
        expect(marks().length).to.equal(1);
        const notes: NodeListOf<SVGGraphicsElement> = div.querySelectorAll<SVGGraphicsElement>(".vf-stavenote");
        expect(marks()[0].left).to.be.greaterThan(notes[0].getBoundingClientRect().left);
        expect(marks()[0].left).to.be.lessThan(notes[1].getBoundingClientRect().left);
    });

    it("keeps later repetitions but draws repeated declarations across parts only once", async (): Promise<void> => {
        const content: string = bpm(80) + note("C") + note("D") + bpm(80) + note("E") + note("F");
        await osmd.load(score(content, content));
        osmd.render();
        expect(marks().length).to.equal(2);
        osmd.Sheet.Instruments[0].Visible = false;
        osmd.render();
        expect(marks().length).to.equal(2);
        const notes: NodeListOf<SVGGraphicsElement> = div.querySelectorAll<SVGGraphicsElement>(".vf-stavenote");
        expect(Math.abs(marks()[1].left - notes[2].getBoundingClientRect().left)).to.be.lessThan(20);
        osmd.Sheet.Instruments[0].Visible = true;
        osmd.render();
        expect(marks().length).to.equal(2);
    });

    it("keeps different printed marks and deduplicates identical note equations", async (): Promise<void> => {
        await osmd.load(score(bpm(80) + bpm(96) + bpm(80, "half") +
            bpm(80, "quarter", "<beat-unit-dot/>") +
            bpm(80, "quarter", "<beat-unit-dot/><beat-unit-dot/>") + note("C", 4, "whole")));
        osmd.render();
        const boxes: DOMRect[] = marks();
        expect(boxes.length).to.equal(5);
        for (let i: number = 0; i < boxes.length; i++) {
            for (let j: number = i + 1; j < boxes.length; j++) {
                expect(separate(boxes[i], boxes[j])).to.equal(true);
            }
        }

        const renderedMarks: NodeListOf<SVGGraphicsElement> = div.querySelectorAll<SVGGraphicsElement>(".vf-stavetempo");
        expect(renderedMarks[4].querySelectorAll("path").length, "the second beat-unit dot is drawn").to.equal(
            renderedMarks[3].querySelectorAll("path").length + 1);
        expect(osmd.Sheet.SourceMeasures[0].TempoInBPM, "double-dotted quarter = 80").to.equal(140);
        const doubleDotted: InstantaneousTempoExpression = osmd.Sheet.SourceMeasures[0].TempoExpressions[4].InstantaneousTempo;
        expect(doubleDotted.dotted).to.equal(true);
        doubleDotted.dotted = false;
        expect(doubleDotted.TempoInQuarterNotesPerMinute).to.equal(80);
        doubleDotted.dotted = true;
        expect(doubleDotted.TempoInQuarterNotesPerMinute).to.equal(120);

        const left: string = "<metronome-note><metronome-type>quarter</metronome-type></metronome-note>";
        const equals: string = "<metronome-relation>equals</metronome-relation>";
        const dotted: string = "<metronome-note><metronome-type>quarter</metronome-type><metronome-dot/></metronome-note>";
        const equation: string = mark(left + equals + dotted);
        await osmd.load(score(equation + equation + mark(dotted + equals + left) + note("C", 4, "whole")));
        osmd.render();
        expect(marks().length).to.equal(2);
        expect(separate(marks()[0], marks()[1])).to.equal(true);

        const untied: string = left + "<metronome-note><metronome-type>eighth</metronome-type></metronome-note>";
        const tied: string = "<beat-unit>quarter</beat-unit><beat-unit-tied><beat-unit>eighth</beat-unit></beat-unit-tied>";
        const quarter: string = "<beat-unit>quarter</beat-unit>";
        const leftTie: string = mark(tied + quarter);
        const rightTie: string = mark(quarter + tied);
        await osmd.load(score(mark(untied + equals + left) + leftTie + leftTie +
            mark(left + equals + untied) + rightTie + rightTie + note("C", 4, "whole")));
        osmd.render();
        expect(marks().length, "tied and untied equations remain distinct on either side").to.equal(4);
        expect(div.querySelectorAll(".vf-metronometie path").length, "identical tied equations are still deduplicated").to.equal(2);
    });

    it("separates nearby marks with the geometric skyline", async (): Promise<void> => {
        osmd.EngravingRules.UseGeometricSkyBottomLineCalculation = true;
        await osmd.load(TestUtils.getScore("test_metronome_close_positions.musicxml"));
        osmd.render();
        expect(marks().length).to.equal(2);
        expect(separate(marks()[0], marks()[1])).to.equal(true);
    });

    it("keeps marks clear of tempo text in separate and shared directions", async (): Promise<void> => {
        for (const [sample, label] of [
            ["test_divisions_after_first_note_JingleBellRock_extract.musicxml", "Moderate swing beat"],
            ["test_metronome_beside_tempo_text.musicxml", "Presto"],
        ]) {
            await osmd.load(TestUtils.getScore(sample));
            osmd.render();
            const text: SVGGraphicsElement = Array.from(div.querySelectorAll<SVGGraphicsElement>("text"))
                .find((element: SVGGraphicsElement): boolean => element.textContent.trim() === label);
            expect(text).to.not.equal(undefined);
            expect(marks().length).to.be.greaterThan(0);
            expect(separate(marks()[0], inkBox(text)), `mark clear of "${label}"`).to.equal(true);
        }
    });

    // Tempo text goes above the staff, also without a placement attribute, and a mark at its time rises over it. Before fix,
    // the calculator set the text's placement to above only after placing the marks: the first render placed the mark lower,
    // as if the text were below the staff, and the next render (e.g. on a resize) or a render after updateGraphic() higher.
    it("lifts a mark over tempo text without a placement attribute like over text placed above, also when rendering again", async (): Promise<void> => {
        /** The direction with tempo text and a metronome mark, the given placement attribute (or none). */
        function tempo(placement: string): string {
            return `<direction${placement}><direction-type><words>Adagio</words></direction-type>` +
                "<direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type></direction>";
        }
        /** The distance between the mark and the tempo text below it, in pixels. */
        function gapAboveText(): number {
            const text: SVGGraphicsElement = Array.from(div.querySelectorAll<SVGGraphicsElement>("text"))
                .find((element: SVGGraphicsElement): boolean => element.textContent.trim() === "Adagio");
            return inkBox(text).top - marks()[0].bottom;
        }
        await osmd.load(score(tempo(' placement="above"') + note("C", 4, "whole")));
        osmd.render();
        const gapToTextAbove: number = gapAboveText();
        await osmd.load(score(tempo("") + note("C", 4, "whole")));
        osmd.render();
        expect(gapAboveText(), "without a placement attribute").to.be.closeTo(gapToTextAbove, 0.01);
        osmd.render();
        expect(gapAboveText(), "without a placement attribute, rendered again").to.be.closeTo(gapToTextAbove, 0.01);
        osmd.updateGraphic();
        osmd.render();
        expect(gapAboveText(), "without a placement attribute, after updateGraphic()").to.be.closeTo(gapToTextAbove, 0.01);
    });

    it("places an end-of-measure mark on the next system and respects the drawing range", async (): Promise<void> => {
        await osmd.load(score(note("C", 4, "whole") + bpm(96), "",
            `<measure number="2"><print new-system="yes"/>${note("D", 4, "whole")}</measure>`));
        osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
        osmd.render();
        expect(marks().length).to.equal(1);
        const notes: NodeListOf<SVGGraphicsElement> = div.querySelectorAll<SVGGraphicsElement>(".vf-stavenote");
        expect(marks()[0].top).to.be.greaterThan(notes[0].getBoundingClientRect().bottom);
        expect(marks()[0].bottom).to.be.lessThan(notes[1].getBoundingClientRect().top);
        osmd.setOptions({drawFromMeasureNumber: 2});
        osmd.render();
        expect(marks().length).to.equal(1);
    });

    it("lifts a rehearsal mark at the same measure start above the mark", async (): Promise<void> => {
        // the mark is raised over the tempo text, to where the rehearsal mark is drawn by default: its box covered the number
        osmd.EngravingRules.PlaceMetronomeMarkBesideTempoText = false;
        await osmd.load(score(`<direction placement="above"><direction-type><rehearsal>A</rehearsal></direction-type></direction>
            <direction placement="above"><direction-type><words>Allegro</words></direction-type><sound tempo="120"/></direction>` +
            bpm(120) + note("C") + note("D") + note("E") + note("F")));
        osmd.render();
        expect(marks().length).to.equal(1);
        const rehearsalMark: DOMRect = inkBox(div.querySelector<SVGGraphicsElement>(".vf-stavesection"));
        expect(rehearsalMark.right, "the marks overlap horizontally").to.be.greaterThan(marks()[0].left);
        expect(rehearsalMark.left, "the marks overlap horizontally").to.be.lessThan(marks()[0].right);
        expect(rehearsalMark.bottom).to.be.lessThan(marks()[0].top);
    });

    it("keeps a note equation inside the right edge of its staffline", async (): Promise<void> => {
        div.style.width = "300px";
        osmd.EngravingRules.StretchLastSystemLine = true;
        await osmd.load(score(note("C") + note("D") + note("E") + note("F") +
            mark("<beat-unit>quarter</beat-unit><beat-unit>quarter</beat-unit><beat-unit-dot/>")));
        osmd.render();
        expect(marks().length).to.equal(1);
        const staffLine: StaffLine = osmd.GraphicSheet.MeasureList[0][0].ParentStaffLine;
        const right: number = div.querySelector("svg").getBoundingClientRect().left +
            (staffLine.PositionAndShape.AbsolutePosition.x + staffLine.PositionAndShape.Size.width) * unitInPixels;
        expect(marks()[0].right).to.be.at.most(right);
    });

    describe("beside the tempo text", (): void => {
        const rehearsal: string = '<direction placement="above"><direction-type><rehearsal>A</rehearsal></direction-type></direction>';

        beforeEach((): void => {
            // a short last system would end before a mark after its text
            osmd.EngravingRules.StretchLastSystemLine = true;
        });

        function words(text: string, rest: string = "", offset: number = 0): string {
            return `<direction placement="above"><direction-type><words>${text}</words></direction-type>${rest}` +
                `${offset ? `<offset>${offset}</offset>` : ""}</direction>`;
        }

        /** Words and a metronome mark in one direction, optionally with a <sound tempo>. */
        function wordsAndMark(text: string, value: number, sound: string = "", attributes: string = ""): string {
            return words(text, `<direction-type><metronome${attributes}><beat-unit>quarter</beat-unit>` +
                `<per-minute>${value}</per-minute></metronome></direction-type>${sound}`);
        }

        /** A measure of a whole note, after the given content. */
        function measure(number: number, content: string): string {
            return `<measure number="${number}">${content}${note("C", 4, "whole")}</measure>`;
        }

        const fourNotes: string = note("C") + note("D") + note("E") + note("F");

        function textElement(text: string): SVGTextElement {
            const element: SVGTextElement = Array.from(div.querySelectorAll<SVGTextElement>("text"))
                .find((candidate: SVGTextElement): boolean => candidate.textContent.trim() === text);
            expect(element, `"${text}" is drawn`).to.not.equal(undefined);
            return element;
        }

        /** How far the baseline of the mark's number is below that of the text, in SVG units (0 on one line). */
        function baselineOffset(text: string, markIndex: number = 0): number {
            const number: SVGTextElement = div.querySelectorAll(".vf-stavetempo")[markIndex].querySelector("text");
            return Number(number.getAttribute("y")) - Number(textElement(text).getAttribute("y"));
        }

        function expectAfter(text: string, markIndex: number = 0): void {
            const gap: number = marks()[markIndex].left - inkBox(textElement(text)).right;
            expect(gap, `gap after "${text}"`).to.be.within(1, 25);
            expect(baselineOffset(text, markIndex), `baseline against "${text}"`).to.be.closeTo(0, 0.5);
        }

        /** The boxes of the marks and texts drawn, to compare two drawings. */
        function positions(): number[][] {
            return Array.from(div.querySelectorAll<SVGGraphicsElement>(".vf-stavetempo, text"))
                .map((element: SVGGraphicsElement): DOMRect => inkBox(element))
                .map((box: DOMRect): number[] => [box.left, box.top, box.width, box.height].map(Math.round));
        }

        /** The quarter notes per minute that playback uses at each note. */
        function playbackTempos(): number[] {
            const iterator: MusicPartManagerIterator = osmd.Sheet.MusicPartManager.getIterator();
            const tempos: number[] = [];
            while (!iterator.EndReached) {
                tempos.push(iterator.CurrentBpm);
                iterator.moveToNext();
            }
            return tempos;
        }

        function tempoLabels(): string[] {
            return osmd.Sheet.SourceMeasures[0].TempoExpressions.map(
                (expression: MultiTempoExpression): string => expression.InstantaneousTempo.Label);
        }

        /** The mark is where it is drawn with the rule off, i.e. by itself. */
        async function expectPlacedByItself(content: string, markIndex: number = 0): Promise<void> {
            await osmd.load(score(content));
            osmd.render();
            const beside: DOMRect = marks()[markIndex];
            osmd.EngravingRules.PlaceMetronomeMarkBesideTempoText = false;
            osmd.render();
            expect(beside.left).to.be.closeTo(marks()[markIndex].left, 0.5);
            expect(beside.top).to.be.closeTo(marks()[markIndex].top, 0.5);
        }

        it("draws a mark after a mood word of its direction, on its line, and plays it", async (): Promise<void> => {
            for (const sound of ["", '<sound tempo="76"/>']) {
                await osmd.load(score(bpm(120) + note("C", 4, "whole"), "",
                    `<measure number="2">${wordsAndMark("Dolce", 76, sound)}${note("D", 4, "whole")}</measure>`));
                osmd.render();
                expect(marks().length).to.equal(2);
                expectAfter("Dolce", 1);
                expect(playbackTempos(), `playback ${sound}`).to.deep.equal([120, 76]);
            }
        });

        it("plays a mood word read as tempo at the tempo of the marks at its time", async (): Promise<void> => {
            const hidden: (value: number, offset?: string) => string = (value: number, offset: string = ""): string =>
                mark(`<beat-unit>quarter</beat-unit><per-minute>${value}</per-minute>`, offset).replace("<metronome>", '<metronome print-object="no">');
            const later: string = `<measure number="2">${note("C", 4, "whole")}</measure>`;
            // a second mark at the same time sets the tempo
            await osmd.load(score(wordsAndMark("Dolce", 76) + hidden(92) + fourNotes, "", later));
            expect(playbackTempos()).to.deep.equal([92, 92, 92, 92, 92]);
            // a second mark in the same direction, two beats later
            const both: string = words("Dolce", '<direction-type><metronome default-x="1"><beat-unit>quarter</beat-unit>' +
                "<per-minute>76</per-minute></metronome></direction-type><direction-type><metronome print-object=\"no\">" +
                "<beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type>", 2);
            await osmd.load(score(both + fourNotes, "", later));
            expect(playbackTempos()).to.deep.equal([76, 76, 90, 90, 90]);
        });

        it("keeps the tempo of a mood word for \"a tempo\", also a word that only adds to a tempo", async (): Promise<void> => {
            await osmd.load(score(bpm(120) + note("C", 4, "whole"), "",
                measure(2, wordsAndMark("Grazioso", 76)) + measure(3, words("a tempo")) + measure(4, "")));
            expect(playbackTempos()).to.deep.equal([120, 76, 76, 76]);
        });

        it("plays a change word at the time of a mood word as without it, in either order", async (): Promise<void> => {
            const marking: string = wordsAndMark("Dolce", 76);
            for (const content of [words("rit.") + marking, marking + words("rit.")]) {
                await osmd.load(score(bpm(120) + note("C", 4, "whole"), "", measure(2, content) + measure(3, words("a tempo"))));
                expect(playbackTempos()).to.deep.equal([120, 120, 120]);
            }
        });

        it("places the mark by itself where the tempo text is not drawn", async (): Promise<void> => {
            osmd.EngravingRules.RenderFirstTempoExpression = false;
            await expectPlacedByItself(words("Allegro") + bpm(120) + fourNotes);
        });

        it("keeps the tempo for \"a tempo\" of a temporary change at the time of a mood word", async (): Promise<void> => {
            await osmd.load(score(bpm(120) + note("C", 4, "whole"), "",
                measure(2, words("piu lento") + wordsAndMark("Dolce", 76)) + measure(3, words("a tempo"))));
            // "piu lento" plays its default of 48 over the mark, as without the mood word
            expect(playbackTempos()).to.deep.equal([120, 48, 120]);
        });

        it("keeps two mood words of one direction a mood, and one beside marks that are not drawn", async (): Promise<void> => {
            const two: string = wordsAndMark("Dolce", 76).replace("</direction-type>",
                "</direction-type><direction-type><words>cantabile</words></direction-type>");
            await osmd.load(score(two + fourNotes));
            expect(tempoLabels()).to.not.include("Dolce");
            expect(tempoLabels()).to.not.include("cantabile");
            osmd.EngravingRules.MetronomeMarksDrawn = false;
            await osmd.load(score(wordsAndMark("Dolce", 76) + fourNotes));
            expect(tempoLabels()).to.not.include("Dolce");
        });

        it("reads a mood word at the time of the mark, also with a default-x of its own", async (): Promise<void> => {
            // the offset applies to the mark, which has no default-x
            for (const sound of ["", '<sound tempo="76"/>']) {
                const late: string = words("Dolce", "<direction-type><metronome><beat-unit>quarter</beat-unit>" +
                    `<per-minute>76</per-minute></metronome></direction-type>${sound}`, 2).replace("<words>", '<words default-x="20">');
                await osmd.load(score(bpm(120) + note("C") + note("D") + late + note("E") + note("F") + note("G"), "",
                    `<measure number="2">${note("C", 4, "whole")}</measure>`));
                osmd.render();
                expectAfter("Dolce", 1);
                // a <sound> without an offset of its own plays where the direction is, two beats before the mark
                expect(playbackTempos(), `playback ${sound}`).to.deep.equal(sound ? [120, 120, 76, 76, 76, 76] : [120, 120, 120, 120, 76, 76]);
            }
        });

        it("keeps the color of a mood word read as tempo", async (): Promise<void> => {
            const colored: string = wordsAndMark("Dolce", 76).replace("<words>", '<words color="#FF0000">');
            await osmd.load(score(colored + fourNotes));
            osmd.render();
            expectAfter("Dolce");
            expect(textElement("Dolce").getAttribute("fill").toLowerCase()).to.equal("#ff0000");
        });

        it("draws the same when rendering again", async (): Promise<void> => {
            await osmd.load(score(wordsAndMark("Dolce", 76) + note("C", 2, "half") + words("Allegro") + bpm(132) + note("E", 2, "half")));
            osmd.render();
            expectAfter("Dolce");
            expectAfter("Allegro", 1);
            const first: number[][] = positions();
            osmd.render();
            expect(positions()).to.deep.equal(first);
        });

        it("draws a mark after tempo text from a separate direction at the same time", async (): Promise<void> => {
            for (const content of [words("Allegro") + bpm(120), bpm(120) + words("Allegro")]) {
                await osmd.load(score(content + fourNotes));
                osmd.render();
                expectAfter("Allegro");
            }
        });

        it("draws a mark after a long tempo text", async (): Promise<void> => {
            await osmd.load(score(words("Allegro moderato ma non troppo") + bpm(120) + fourNotes));
            osmd.render();
            expectAfter("Allegro moderato ma non troppo");
        });

        it("places the mark by itself over a text of two lines", async (): Promise<void> => {
            // the <sound tempo> makes the two lines a tempo text
            await expectPlacedByItself(words("Allegro\nassai", '<sound tempo="120"/>') + bpm(120) + fourNotes);
        });

        it("places the mark by itself over a text with a dashed line", async (): Promise<void> => {
            const dashes: (type: string) => string = (type: string): string =>
                `<direction placement="above"><direction-type><dashes type="${type}"/></direction-type></direction>`;
            await osmd.load(score(words("rit.") + bpm(120) + fourNotes));
            osmd.render();
            expectAfter("rit."); // without the line, there is room
            await expectPlacedByItself(words("rit.", '<direction-type><dashes type="start"/></direction-type>') + bpm(120) +
                fourNotes + dashes("stop"));
        });

        it("places the mark by itself where the dashed line of another tempo text would cross it", async (): Promise<void> => {
            const dashes: (type: string) => string = (type: string): string =>
                `<direction-type><dashes type="${type}"/></direction-type>`;
            const high: string = note("B").replace("<octave>4", "<octave>5");
            await expectPlacedByItself(words("rit.", dashes("start")) + high + wordsAndMark("Andante", 76) +
                note("C") + note("C") + note("C") + `<direction placement="above">${dashes("stop")}</direction>`);
        });

        it("draws a mark after the text above a dashed line below the staff", async (): Promise<void> => {
            const below: (contents: string) => string = (contents: string): string =>
                `<direction placement="below"><direction-type>${contents}</direction-type></direction>`;
            await osmd.load(score(below("<words>cresc.</words>").replace("</direction>",
                '<direction-type><dashes type="start"/></direction-type></direction>') + words("Allegro") + bpm(120) +
                fourNotes + below('<dashes type="stop"/>')));
            osmd.render();
            expectAfter("Allegro");
        });

        it("places the mark by itself where the tempo text is only a space", async (): Promise<void> => {
            await expectPlacedByItself(words("&#160;", '<sound tempo="100"/>') + bpm(100) + fourNotes);
        });

        it("leaves the mark over the text, and a mood word a mood, when the rule is off", async (): Promise<void> => {
            osmd.EngravingRules.PlaceMetronomeMarkBesideTempoText = false;
            await osmd.load(score(words("Allegro") + bpm(120) + fourNotes));
            osmd.render();
            expect(marks()[0].bottom).to.be.at.most(inkBox(textElement("Allegro")).top);
            await osmd.load(score(wordsAndMark("Dolce", 76) + fourNotes));
            osmd.render();
            expect(tempoLabels()).to.not.include("Dolce");
            textElement("Dolce");
        });

        it("places the mark by itself where it would leave the staffline", async (): Promise<void> => {
            div.style.width = "400px";
            const marking: string = words("Allegro moderato") + bpm(120);
            await osmd.load(score(marking + fourNotes));
            osmd.render();
            expectAfter("Allegro moderato"); // at the start of the measure, there is room
            await expectPlacedByItself(note("C") + note("D") + note("E") + marking + note("F"));
        });

        it("places the mark by itself where it would run into high notes", async (): Promise<void> => {
            const eighth: string = note("C", 1, "eighth");
            const content: (following: string) => string = (following: string): string =>
                "<attributes><divisions>2</divisions></attributes>" + words("Allegro") + bpm(120) + eighth + following.repeat(7);
            await osmd.load(score(content(eighth)));
            osmd.render();
            expectAfter("Allegro");
            await expectPlacedByItself(content(eighth.replace("<octave>4", "<octave>6")));
        });

        it("places the mark by itself where another tempo text is in the way", async (): Promise<void> => {
            // eighth notes, two divisions to the quarter note
            const eighth: string = note("C", 1, "eighth");
            const content: (next: string) => string = (next: string): string =>
                "<attributes><divisions>2</divisions></attributes>" + words("Allegro") + bpm(120) + eighth + next + eighth.repeat(7);
            await osmd.load(score(content("")));
            osmd.render();
            expectAfter("Allegro");
            await expectPlacedByItself(content(words("Presto")));
        });

        it("draws only the first of two marks at one time after the text", async (): Promise<void> => {
            await osmd.load(score(words("Allegro") + bpm(120) + bpm(60, "half") + fourNotes));
            osmd.render();
            expect(marks().length).to.equal(2);
            expectAfter("Allegro");
            expect(separate(marks()[0], marks()[1])).to.equal(true);
            expect(separate(marks()[1], inkBox(textElement("Allegro")))).to.equal(true);
        });

        it("keeps a mood word a mood beside a mark that is not printed, or has no number", async (): Promise<void> => {
            for (const content of [wordsAndMark("Dolce", 76, "", ' print-object="no"'),
                words("Dolce", "<direction-type><metronome><beat-unit>quarter</beat-unit><beat-unit>half</beat-unit></metronome></direction-type>")]) {
                await osmd.load(score(content + fourNotes));
                osmd.render();
                expect(tempoLabels()).to.not.include("Dolce");
                textElement("Dolce");
            }
        });

        it("lifts a rehearsal mark above the text and the mark beside it", async (): Promise<void> => {
            await osmd.load(score(rehearsal + words("Allegro") + bpm(120) + fourNotes));
            osmd.render();
            expectAfter("Allegro");
            const box: DOMRect = inkBox(div.querySelector<SVGGraphicsElement>(".vf-stavesection"));
            expect(separate(box, marks()[0])).to.equal(true);
            expect(box.bottom).to.be.at.most(inkBox(textElement("Allegro")).top);
        });
    });
});
