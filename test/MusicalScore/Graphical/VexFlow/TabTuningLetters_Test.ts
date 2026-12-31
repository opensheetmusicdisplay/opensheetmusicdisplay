import { expect, vi } from "vitest";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { VexFlowTabMeasure } from "../../../../src/MusicalScore/Graphical/VexFlow/VexFlowTabMeasure";
import { TabNote } from "../../../../src/MusicalScore/VoiceData/TabNote";
import { ITextMeasurer } from "../../../../src/MusicalScore/Interfaces/ITextMeasurer";
import { TestUtils } from "../../../Util/TestUtils";

describe("TAB tuning letters", () => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => { div = TestUtils.getDivElement(document); div.style.width = "1100px"; });
    afterEach(() => { vi.restoreAllMocks(); osmd?.clear(); div.remove(); });

    function sample(): Document { return TestUtils.getScore("test_tab_tuning_letters.musicxml").cloneNode(true) as Document; }
    async function render(enabled?: boolean, score: Document = sample(), backend: "svg" | "canvas" = "svg"): Promise<void> {
        osmd?.clear();
        osmd = new OpenSheetMusicDisplay(div, {autoResize: false, newSystemFromXML: true, backend});
        if (enabled !== undefined) { osmd.EngravingRules.TabTuningLettersRendered = enabled; }
        await osmd.load(score);
        osmd.render();
    }
    function measure(index: number = 0, staff: number = 0): VexFlowTabMeasure {
        return osmd.GraphicSheet.MeasureList[index][staff] as VexFlowTabMeasure;
    }
    function texts(index: number = 0, staff: number = 0): SVGTextElement[] {
        return Array.from(measure(index, staff).getSVGGElement().querySelectorAll<SVGTextElement>(".vf-tab-tuning text"));
    }
    function letters(index: number = 0, staff: number = 0): string[] { return texts(index, staff).map(text => text.textContent); }
    function geometry(): string[] {
        return Array.from(div.querySelectorAll("path, text")).map(element =>
            [element.textContent, ...["d", "x", "y", "font-family", "font-size"].map(attribute => element.getAttribute(attribute))].join("|"));
    }
    function sourceNotes(): string[] {
        return osmd.GraphicSheet.MeasureList.flatMap(row => row.flatMap(m => m.staffEntries.flatMap(entry =>
            entry.graphicalVoiceEntries.flatMap(voice => voice.notes.map(note => {
                const source: TabNote = note.sourceNote as TabNote;
                return [source.Pitch?.ToString(), source.Length.RealValue, source.StringNumberTab, source.FretNumber].join("|");
            })))));
    }

    it("keeps the default TAB clef and restores it without changing source notes or tuning data", async () => {
        await render();
        expect(osmd.EngravingRules.TabTuningLettersRendered).to.equal(false);
        expect(letters()).to.deep.equal([]);
        expect(measure().getSVGGElement().querySelector(".vf-clef path")).not.to.equal(null);
        const original: string[] = geometry();
        const notes: string[] = sourceNotes();
        const tuning: string[][] = osmd.Sheet.SourceMeasures[0].TabTuningNames.map(names => names.slice());
        const pitches: number[][] = osmd.Sheet.Staves.map(staff => staff.StringTuning.slice());
        osmd.EngravingRules.TabTuningLettersRendered = true;
        osmd.updateGraphic(); osmd.render();
        expect(letters()).to.deep.equal(["E", "B", "G", "D", "A", "E"]);
        for (const [line, text] of texts().entries()) {
            expect(Number(text.getAttribute("y"))).to.be.closeTo(measure().getVFStave().getYForLine(line) + 3.5, 0.01);
        }
        expect(sourceNotes()).to.deep.equal(notes);
        expect(osmd.Sheet.SourceMeasures[0].TabTuningNames).to.deep.equal(tuning);
        expect(osmd.Sheet.Staves.map(staff => staff.StringTuning)).to.deep.equal(pitches);
        osmd.EngravingRules.TabTuningLettersRendered = false;
        osmd.updateGraphic(); osmd.render();
        expect(geometry()).to.deep.equal(original);
    });

    it("preserves alternate-tuning spelling and independent string counts across retunings, systems and draw ranges", async () => {
        await render(true);
        for (let index: number = 0; index < 3; index++) {
            expect(letters(index)).to.deep.equal(["E", "B", "G", "D", "A", index === 0 ? "E" : "D"]);
            expect(letters(index, 1)).to.deep.equal(["G♭", "D♭", "A♭", "E♭"]);
        }
        osmd.setOptions({drawFromMeasureNumber: 3}); osmd.render();
        expect(letters(2)).to.deep.equal(["E", "B", "G", "D", "A", "D"]);
        const midMeasure: Document = sample();
        const second: Element = midMeasure.querySelectorAll('part[id="P1"] measure')[1];
        second.querySelector("pitch step").textContent = "E";
        second.append(second.querySelector("attributes")); // Retune after this measure's note, not before its clef.
        await render(true, midMeasure);
        expect(letters(1)).to.deep.equal(["E", "B", "G", "D", "A", "E"]);
        expect(letters(2)).to.deep.equal(["E", "B", "G", "D", "A", "D"]);
        const score: Document = sample();
        const tuning: Element = score.querySelector('part[id="P2"] staff-tuning');
        tuning.querySelector("tuning-step").textContent = "D";
        tuning.querySelector("tuning-alter").textContent = "1";
        await render(true, score);
        expect(letters(0, 1)).to.deep.equal(["G♭", "D♭", "A♭", "D♯"]);
        // A seventh string has its own declared tuning; no six-string default is inferred.
        const details: Element = score.querySelector('part[id="P1"] staff-details');
        details.querySelector("staff-lines").textContent = "7";
        const extra: Element = details.querySelector("staff-tuning").cloneNode(true) as Element;
        extra.setAttribute("line", "7"); extra.querySelector("tuning-step").textContent = "F";
        extra.querySelector("tuning-octave").textContent = "4"; details.append(extra);
        await render(true, score);
        expect(letters()).to.deep.equal(["F", "E", "B", "G", "D", "A", "E"]);
    });

    it("falls back for missing or unsupported declarations and respects standard clefs and clef visibility", async () => {
        const changes: ((score: Document) => void)[] = [
            (xml): void => { xml.querySelectorAll('part[id="P1"] staff-tuning').forEach(tuning => tuning.remove()); },
            (xml): void => { xml.querySelector("staff-tuning").remove(); },
            (xml): void => { xml.querySelector("tuning-step").textContent = "H"; },
            (xml): void => { xml.querySelector("tuning-octave").remove(); },
            (xml): void => { xml.querySelector("staff-tuning").setAttribute("line", "7"); },
            (xml): void => {
                const alter: Element = xml.createElement("tuning-alter"); alter.textContent = "0.5";
                xml.querySelector("staff-tuning").insertBefore(alter, xml.querySelector("tuning-octave"));
            }
        ];
        TestUtils.catchLogs(); // Invalid declarations can also trigger the existing numeric-tuning reader's warnings.
        for (const change of changes) {
            const xml: Document = sample(); change(xml);
            await render(true, xml);
            expect(letters()).to.deep.equal([]);
            expect(measure().getSVGGElement().querySelector(".vf-clef path")).not.to.equal(null);
        }
        const score: Document = sample();
        score.querySelector('part[id="P2"] clef sign').textContent = "G";
        score.querySelector('part[id="P2"] clef line').textContent = "2";
        score.querySelector('part[id="P2"] staff-lines').textContent = "5";
        score.querySelectorAll('part[id="P2"] technical').forEach(technical => technical.remove());
        await render(true, score);
        expect(letters(0, 1)).to.deep.equal([]);
        expect(measure(0, 1).getSVGGElement().querySelector(".vf-clef path")).not.to.equal(null);
        osmd.EngravingRules.RenderClefsAtBeginningOfStaffline = false;
        osmd.updateGraphic(); osmd.render();
        expect(div.querySelector(".vf-tab-tuning")).to.equal(null);
    });

    it("reserves measured clef space and draws styled letters in SVG and Canvas after reflow", async () => {
        await render(true);
        const normal: number = measure().beginInstructionsWidth;
        const measurer: ITextMeasurer = osmd.EngravingRules.TextMeasurer;
        const width: (text: string, font: string) => number = measurer.computeTextWidthInCssFont.bind(measurer);
        measurer.computeTextWidthInCssFont = (text: string, font: string): number => width(text, font) + 50;
        osmd.updateGraphic(); osmd.render();
        expect(measure().beginInstructionsWidth).to.be.greaterThan(normal + 1);
        measurer.computeTextWidthInCssFont = undefined; // Existing custom measurers need not implement CSS-font measurement.
        osmd.EngravingRules.VexFlowTextFontFamily = "Courier New";
        osmd.EngravingRules.PageBackgroundColor = "#111111";
        osmd.setOptions({defaultColorMusic: "#cc0000"});
        div.style.width = "650px"; osmd.Zoom = 1.2;
        osmd.updateGraphic(); osmd.render();
        const clef: any = measure().getVFStave().getModifiers().find(modifier => modifier.getCategory() === "clefs");
        for (const text of texts()) {
            expect(getComputedStyle(text).fontFamily).to.contain("Courier New");
            expect(getComputedStyle(text).fill).to.equal("rgb(204, 0, 0)");
            expect(getComputedStyle(text.previousElementSibling).fill).to.equal("rgb(17, 17, 17)");
            expect(Number(text.getAttribute("x")) + text.getBBox().width / 2).to.be.closeTo(clef.getX() + clef.getWidth() / 2, 0.1);
        }
        const original: string[] = geometry(); osmd.render(); expect(geometry()).to.deep.equal(original);
        for (const path of div.querySelectorAll("path")) { expect(path.getAttribute("d")).not.to.match(/NaN|Infinity/); }

        const painted: {text: string, font: string, x: number, y: number, canvas: HTMLCanvasElement}[] = [];
        const fillText: typeof CanvasRenderingContext2D.prototype.fillText = CanvasRenderingContext2D.prototype.fillText;
        vi.spyOn(CanvasRenderingContext2D.prototype, "fillText").mockImplementation(function(this: CanvasRenderingContext2D,
                text: string, x: number, y: number, maxWidth?: number): void {
            if (div.contains(this.canvas as HTMLCanvasElement) && /^[A-G][♭♯]*$/.test(text)) {
                const point: DOMPoint = new DOMPoint(x, y).matrixTransform(this.getTransform());
                painted.push({text, font: this.font, x: point.x, y: point.y, canvas: this.canvas as HTMLCanvasElement});
            }
            if (maxWidth === undefined) { fillText.call(this, text, x, y); } else { fillText.call(this, text, x, y, maxWidth); }
        });
        await render(true, sample(), "canvas");
        expect(painted.map(call => call.text).slice(0, 6)).to.deep.equal(["E", "B", "G", "D", "A", "E"]);
        expect(painted).to.have.length(30);
        for (const call of painted) {
            expect(call.font).to.match(/10\.6667px|10\.666667px/);
            const pixels: Uint8ClampedArray = call.canvas.getContext("2d")
                .getImageData(Math.floor(call.x), Math.floor(call.y) - 9, 14, 4).data;
            expect(pixels.some((value, index) => index % 4 === 3 && value > 0)).to.equal(true);
        }
    });
});
