import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { BrailleConverter } from "../../../src/Plugins/Braille/BrailleConverter";
import { BRAILLE_BLANK_CELL, textToBraille } from "../../../src/Plugins/Braille/BrailleSymbols";

type LyricOptions = { above?: boolean, verse?: number, syllabic?: string, extend?: boolean };

/** Lyrics with placement="above" have lines of their own above the staff, apart from those below it. */
describe("Lyrics above the staff", () => {
    const backup: string = "<backup><duration>4</duration></backup>";
    const newSystem: string = "<print new-system=\"yes\"/>";
    const typeNames: { [duration: number]: string } = { 1: "quarter", 2: "half", 3: "half", 4: "whole" };
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "1300px";
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
        osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    function lyric(text: string, { above = true, verse = 1, syllabic = "single", extend = false }: LyricOptions = {}): string {
        return `<lyric number="${verse}"${above ? " placement=\"above\"" : ""}><syllabic>${syllabic}</syllabic><text>${text}</text>` +
            `${extend ? "<extend/>" : ""}</lyric>`;
    }
    /** A note with a duration in quarters. */
    function note(pitch: string, duration: number, content: string = "", voice: number = 1, staff: number = 1): string {
        return `<note><pitch><step>${pitch[0]}</step><octave>${pitch[1]}</octave></pitch><duration>${duration}</duration><voice>${voice}</voice>
            <type>${typeNames[duration]}</type>${duration === 3 ? "<dot/>" : ""}<staff>${staff}</staff>${content}</note>`;
    }
    function direction(type: string): string {
        return `<direction placement="above"><direction-type>${type}</direction-type></direction>`;
    }
    /** A score of parts with 4/4 measures. */
    function scoreOf(parts: string[][], staves: number = 1): string {
        const clefs: string = Array.from({ length: staves }, (_: unknown, i: number): string =>
            `<clef number="${i + 1}"><sign>G</sign><line>2</line></clef>`).join("");
        const attributes: string = "<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>" +
            `<staves>${staves}</staves>${clefs}</attributes>`;
        return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list>
            ${parts.map((_: string[], i: number): string => `<score-part id="P${i}"><part-name/></score-part>`).join("")}</part-list>
            ${parts.map((measures: string[], i: number): string => `<part id="P${i}">${measures.map((measure: string, m: number): string =>
                `<measure number="${m + 1}">${m === 0 ? attributes : ""}${measure}</measure>`).join("")}</part>`).join("")}</score-partwise>`;
    }
    async function render(measures: string[]): Promise<void> {
        await osmd.load(scoreOf([measures]));
        osmd.render();
    }
    /** The boxes of the drawn elements of a class, in pixels. */
    function boxes(selector: string): DOMRect[] {
        return Array.from(container.querySelectorAll<SVGGraphicsElement>(selector), (element: SVGGraphicsElement): DOMRect =>
            DOMRect.fromRect(element.getBBox())); // with right and bottom
    }
    /** The box of the drawn lyric with the text. */
    function lyricBox(text: string, index: number = 0): DOMRect {
        const elements: SVGGraphicsElement[] = Array.from(container.querySelectorAll<SVGGraphicsElement>(".osmd-lyrics"))
            .filter((element: SVGGraphicsElement): boolean => element.textContent === text);
        expect(elements.length, `drawn lyrics "${text}"`).to.be.greaterThan(index);
        return DOMRect.fromRect(elements[index].getBBox());
    }
    function staffTop(system: number = 0, staff: number = 0): number {
        return osmd.GraphicSheet.MusicPages[0].MusicSystems[system].StaffLines[staff].PositionAndShape.AbsolutePosition.y * 10;
    }
    /** Checks that what is drawn is above the staff of its system. */
    function expectAbove(selector: string): void {
        const tops: number[] = osmd.GraphicSheet.MusicPages[0].MusicSystems.map((_: unknown, i: number): number => staffTop(i));
        for (const { y, bottom } of boxes(selector)) {
            expect(tops.some((top: number): boolean => bottom < top && y > top - 100), `${selector} at y ${y}, staves at ${tops}`).to.equal(true);
        }
    }
    function measureWidth(index: number): number {
        return osmd.GraphicSheet.MeasureList[index][0].minimumStaffEntriesWidth;
    }
    function overlap(a: DOMRect, b: DOMRect): boolean {
        return a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
    }
    function expectNoOverlap(first: DOMRect[], second: DOMRect[], what: string): void {
        expect(first.length, `${what}: the first are drawn`).to.be.greaterThan(0);
        expect(second.length, `${what}: the second are drawn`).to.be.greaterThan(0);
        expect(first.some((a: DOMRect): boolean => second.some((b: DOMRect): boolean => overlap(a, b))), what).to.equal(false);
    }

    it("draws the lyrics of two voices on both sides of the staff", async () => {
        await render([note("G5", 2, lyric("high")) + note("G5", 2, lyric("up")) + backup +
            note("C4", 2, lyric("low", { above: false }), 2) + note("C4", 2, lyric("down", { above: false }), 2)]);
        for (const text of ["high", "up"]) {
            expect(lyricBox(text).bottom, text).to.be.lessThan(staffTop());
        }
        expect(lyricBox("high").y, "one line above").to.be.closeTo(lyricBox("up").y, 0.01);
        for (const text of ["low", "down"]) {
            expect(lyricBox(text).y, text).to.be.greaterThan(staffTop() + 40);
        }
        expectNoOverlap(boxes(".osmd-lyrics"), boxes(".vf-stavenote"), "lyrics and notes");
    });

    it("stacks verses with the last one nearest to the staff, also with line breaks", async () => {
        const verses: (first: string, second: string) => string = (first, second) => lyric(first) + lyric(second, { verse: 2 });
        await render([note("G5", 2, verses("one", "two")) + note("G5", 2, verses("three", "four\nmore"))]);
        expectAbove(".osmd-lyrics, .osmd-dash, .osmd-extender");
        const lines: { [text: string]: number } = {};
        for (const label of osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(staffEntry => staffEntry.LyricsEntries)) {
            lines[label.LyricsEntry.Text] = label.VerseLineY;
        }
        expect(lines.one, "verse 1").to.be.closeTo(lines.three, 0.01);
        expect(lines.two, "verse 2").to.be.closeTo(lines["four\nmore"], 0.01);
        expect(lines.two - lines.one, "from verse 1 to 2").to.be.closeTo(
            osmd.EngravingRules.LyricsHeight + osmd.EngravingRules.VerticalBetweenLyricsDistance, 0.01);
        expectNoOverlap(boxes(".osmd-lyrics"), boxes(".vf-stavenote"), "lyrics and notes");
    });

    it("draws a chorus under the verses, also at the same note", async () => {
        await osmd.load(scoreOf([[note("G5", 2, lyric("one")) + note("G5", 2, lyric("two")) + backup +
            note("C4", 2, "", 2) + note("C4", 2, lyric("la").replace("number=\"1\"", "number=\"chorus\""), 2)]]));
        osmd.render();
        expectAbove(".osmd-lyrics");
        expect(lyricBox("la").y - lyricBox("two").y, "from the verse to the chorus").to.be.closeTo(25, 0.1);
        expect(lyricBox("one").y, "the verse stays on its line").to.be.closeTo(lyricBox("two").y, 0.1);
    });

    it("draws verse numbers left of the lyrics that start a system", async () => {
        const measure: string = note("G4", 2, lyric("1. Sun")) + note("G4", 2, lyric("set"));
        await render([measure, newSystem + measure]);
        expectAbove(".osmd-lyrics, .osmd-dash, .osmd-extender");
        const lyrics: number[] = [0, 1].map((index: number): number => lyricBox("1. Sun", index).x - boxes(".vf-notehead")[2 * index].x);
        expect(lyrics[1], "x from the note in system 2").to.be.closeTo(lyrics[0], 1);
    });

    it("keeps extend lines and dashes clear of the notes under them", async () => {
        await render([note("E4", 1, lyric("Ah", { extend: true })) + note("C6", 1) + note("E6", 1) + note("G4", 1, lyric("men")),
            newSystem + note("E4", 1, lyric("Glo", { syllabic: "begin" })) + note("C6", 1) + note("E6", 1) +
                note("G4", 1, lyric("ry", { syllabic: "end" }))]);
        expectAbove(".osmd-lyrics, .osmd-dash, .osmd-extender");
        expectNoOverlap(boxes(".osmd-extender"), boxes(".vf-stavenote"), "extend line and notes");
        expectNoOverlap(boxes(".osmd-dash"), boxes(".vf-stavenote"), "dashes and notes");
        expect(boxes(".osmd-extender")[0].y, "the line is on the line of the lyrics").to.be.within(lyricBox("Ah").y, lyricBox("Ah").bottom);
        expect(boxes(".osmd-dash")[0].y, "the dash is on the line of the lyrics").to.be.closeTo(lyricBox("Glo").y, 1);
    });

    it("continues dashes and extend lines on the line of their verse in the next system", async () => {
        const high: string = newSystem + note("C6", 1) + note("E6", 1) + note("G5", 1);
        await render([
            note("G4", 4, lyric("Glo", { syllabic: "begin" })), high + note("G5", 1, lyric("ry", { syllabic: "end", extend: true })),
            high + note("G5", 1, lyric("sing", { extend: true })), high + note("G5", 1)
        ]);
        expectAbove(".osmd-lyrics, .osmd-dash, .osmd-extender");
        const { EngravingRules: rules, GraphicSheet: { MusicPages: [page] } } = osmd;
        expect(page.MusicSystems.length).to.equal(4);
        const [, second, third, fourth] = page.MusicSystems.map(({ StaffLines: [staffLine] }) => staffLine);
        expect(second.LyricsDashes[0].PositionAndShape.RelativePosition.y, "dash").to.be.closeTo(
            second.Measures[0].staffEntries[3].LyricsEntries[0].VerseLineY, 0.3); // a dash in a narrow space is smaller
        expect(third.LyricLines[0].Start.y, "extend line").to.be.closeTo(
            third.Measures[0].staffEntries[3].LyricsEntries[0].VerseLineY - rules.LyricsHeight / 4, 0.01);
        // system 4 has no lyrics, only the line, which goes over the notes too
        expect(fourth.LyricLines.length, "extend line without lyrics").to.equal(1);
        expectNoOverlap(boxes(".osmd-extender"), boxes(".vf-stavenote"), "extend lines and notes");
        expectNoOverlap(boxes(".osmd-dash"), boxes(".vf-stavenote"), "dashes and notes");
    });

    it("draws chord symbols, dynamics and words over the lyrics, their dashes and extend lines", async () => {
        const chord: string = "<harmony><root><root-step>C</root-step></root><kind>major-seventh</kind></harmony>";
        await render([
            chord + note("G4", 1, lyric("Glo", { syllabic: "begin" })) + chord + note("G4", 1) + note("G4", 2, lyric("ry", { syllabic: "end" })),
            direction("<dynamics><f/></dynamics>") + note("G4", 1, lyric("sing", { extend: true })) + direction("<words>dolce</words>") + note("G4", 3)
        ]);
        expectAbove(".osmd-lyrics, .osmd-dash, .osmd-extender");
        // the box of a text has the full height of its font, more than its letters
        const letters: (selector: string) => DOMRect[] = selector => boxes(selector).map(({ x, y, width, height }: DOMRect): DOMRect =>
            new DOMRect(x, y + height * 0.15, width, height * 0.7));
        const marks: DOMRect[] = [".osmd-chord-symbol", ".osmd-dynamic", ".osmd-words"].flatMap(letters);
        expect(marks.length, "2 chord symbols, 1 dynamic and 1 text").to.equal(4);
        expectNoOverlap(letters(".osmd-lyrics"), marks, "lyrics and marks");
        expectNoOverlap(letters(".osmd-dash"), marks, "dashes and marks");
        expectNoOverlap(boxes(".osmd-extender"), marks, "extend line and marks");
        const lyricsTop: number = lyricBox("sing").y;
        expect(marks.every(({ y }: DOMRect): boolean => y < lyricsTop), "the marks are higher").to.equal(true);
    });

    it("draws marks over the lyrics also at a note without one", async () => {
        const chord: string = "<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>";
        for (const [mark, selector] of [[chord, ".osmd-chord-symbol"], [direction("<dynamics><f/></dynamics>"), ".osmd-dynamic"]]) {
            await render([note("G4", 1, lyric("Sing")) + note("G4", 1) + mark + note("G4", 1) + note("G4", 1, lyric("on"))]);
            expectAbove(".osmd-lyrics");
            const [{ y, height }] = boxes(selector);
            // the box of a text has the full height of its font, more than its letters
            expect(y + height * 0.85, selector).to.be.lessThan(lyricBox("Sing").y + height * 0.15);
        }
    });

    it("continues an extend line on a line of its own in a system where only another verse is sung", async () => {
        await render([note("G4", 4, lyric("Ah", { extend: true })),
            newSystem + note("G4", 4) + backup + note("C4", 2, lyric("two", { verse: 2 }), 2) + note("C4", 2, lyric("more", { verse: 2 }), 2),
            newSystem + note("G4", 4, lyric("men"))]);
        expectAbove(".osmd-lyrics, .osmd-extender");
        const lines: DOMRect[] = boxes(".osmd-extender").filter(({ y }: DOMRect): boolean => y > staffTop(0));
        expectNoOverlap(lines, [lyricBox("two"), lyricBox("more")], "the extend line of verse 1 and verse 2");
    });

    it("draws slurs and octave shifts under the lyrics", async () => {
        const slur: (type: string) => string = type => `<notations><slur type="${type}" number="1"/></notations>`;
        await render([
            note("G5", 2, slur("start") + lyric("Glo")) + note("A5", 2, slur("stop") + lyric("ry")),
            direction("<octave-shift type=\"down\" size=\"8\"/>") + note("C6", 2, lyric("up")) + note("D6", 2, lyric("high")) +
                direction("<octave-shift type=\"stop\" size=\"8\"/>")
        ]);
        const { MusicPages: [{ MusicSystems: [{ StaffLines: [staffLine] }] }] } = osmd.GraphicSheet;
        const [graphicalSlur] = staffLine.GraphicalSlurs;
        const lyricsBottom: number = staffLine.Measures[0].staffEntries[0].LyricsEntries[0].GraphicalLabel.PositionAndShape.RelativePosition.y;
        expect(Math.min(graphicalSlur.bezierStartControlPt.y, graphicalSlur.bezierEndControlPt.y), "slur").to.be.greaterThan(lyricsBottom);
        const octaveShift: number = staffLine.OctaveShifts[0].PositionAndShape.RelativePosition.y;
        expect(octaveShift, "octave shift").to.be.within(lyricsBottom, 0);
    });

    it("makes room under the staff above, in one instrument and between two", async () => {
        const low: string = note("C4", 2, lyric("low", { above: false })) + note("A3", 2, lyric("down", { above: false }));
        const high: (staff: number) => string = staff => note("E6", 2, lyric("high"), 5, staff) + note("C6", 2, lyric("up"), 5, staff);
        await osmd.load(scoreOf([[low + backup + high(2)]], 2));
        osmd.render();
        for (const text of ["high", "up"]) {
            expect(lyricBox(text).bottom, text).to.be.lessThan(staffTop(0, 1));
            expectNoOverlap([lyricBox(text)], [...boxes(".vf-stavenote"), lyricBox("low"), lyricBox("down")], `${text} in a piano staff`);
        }
        await osmd.load(scoreOf([[low], [high(1)]]));
        osmd.render();
        for (const text of ["high", "up"]) {
            expectNoOverlap([lyricBox(text)], [...boxes(".vf-stavenote"), lyricBox("low"), lyricBox("down")], `${text} under another part`);
        }
    });

    it("reserves no space above the staff without RenderLyrics", async () => {
        const measure: (content: string) => string = content => direction("<words>dolce</words>") + note("G4", 4, content);
        const wordsDistances: number[] = [];
        osmd.EngravingRules.RenderLyrics = false;
        for (const content of [lyric("Sing", { extend: true }), ""]) {
            await render([measure(content), note("G4", 4)]);
            expect(boxes(".osmd-lyrics, .osmd-extender").length).to.equal(0);
            wordsDistances.push(staffTop() - boxes(".osmd-words")[0].bottom);
        }
        expect(wordsDistances[0]).to.be.closeTo(wordsDistances[1], 0.01);
    });

    it("draws the same in a second render", async () => {
        const measure: string = direction("<dynamics><f/></dynamics>") +
            note("G5", 1, lyric("1. Glo", { syllabic: "begin" }) + lyric("2. Sing", { verse: 2 })) +
            note("C6", 1) + note("G5", 2, lyric("ry", { syllabic: "end", extend: true }));
        await render([measure, note("G5", 4), newSystem + note("E6", 2) + note("G5", 2, lyric("on")), measure]);
        const drawing: () => string = () => JSON.stringify(boxes("svg text, svg path, svg rect")
            .map(({ x, y, width, height }: DOMRect): string[] => [x, y, width, height].map((value: number): string => value.toFixed(2))));
        const first: string = drawing();
        osmd.render();
        expect(drawing()).to.equal(first);
        expect(lyricBox("on").bottom).to.be.lessThan(staffTop(1));
    });

    it("draws the same with renderNext()", async () => {
        const systems: string[] = [newSystem + note("G4", 4, lyric("Glo", { syllabic: "begin" })),
            newSystem + note("E6", 2) + note("G5", 2, lyric("ry", { syllabic: "end", extend: true })),
            newSystem + note("C6", 2) + note("G5", 2), newSystem + note("G5", 4, lyric("on"))];
        const measures: string[] = [...systems, ...systems, ...systems, ...systems]; // enough for several batches
        const drawing: () => string[] = () => boxes(".osmd-lyrics, .osmd-dash, .osmd-extender")
            .map(({ x, y, width }: DOMRect): string => [x, y, width].map((value: number): string => value.toFixed(1)).join(" ")).sort();
        await render(measures);
        expectAbove(".osmd-lyrics, .osmd-dash, .osmd-extender");
        const rendered: string[] = drawing();
        await osmd.load(scoreOf([measures]));
        let batches: number = 1;
        while (!osmd.renderNext({ systems: 1 }).done && batches < 20) {
            batches++;
        }
        expect(batches, "batches").to.be.within(2, 19);
        expect(drawing()).to.deep.equal(rendered);
    });

    it("spaces a long lyric at the end of a measure and the next one like below the staff, but not apart from one below", async () => {
        const long: string = "strengthened";
        const widths: (first: LyricOptions, second: LyricOptions) => Promise<number[]> = async (first, second) => {
            await render([note("G4", 3) + note("G4", 1, lyric(long, first)), note("G4", 1, lyric("on", second)) + note("G4", 3)]);
            return [measureWidth(0), measureWidth(1)];
        };
        const [below, above, mixed] = [
            await widths({ above: false }, { above: false }), await widths({}, {}), await widths({}, { above: false })];
        expect(above[0], "measure 1").to.be.closeTo(below[0], 0.01);
        expect(above[1], "measure 2").to.be.closeTo(below[1], 0.01);
        expect(mixed[1], "measure 2 with its lyric on the other side").to.be.lessThan(above[1]);
        await widths({}, {});
        expectNoOverlap([lyricBox(long)], [lyricBox("on")], "the lyrics");
    });

    it("ends an extend line above only at the next lyric above", async () => {
        await render([note("G5", 1, lyric("Ah", { extend: true })) + note("G5", 1) + note("G5", 1) + note("G5", 1, lyric("men")) + backup +
            note("C4", 1, "", 2) + note("C4", 1, lyric("low", { above: false }), 2) + note("C4", 2, "", 2)]);
        const [line] = boxes(".osmd-extender");
        expect(line.right, "the end of the line").to.be.greaterThan(boxes(".vf-notehead")[2].x);
    });

    it("ends an extend line where its voice goes on singing, or is gone, on the other side", async () => {
        const held: (above: boolean, voice?: number) => string = (above, voice) =>
            note("G4", 2, lyric("Ah", { above, extend: true }), voice) + note("G4", 2, "", voice);
        const sung: (above: boolean) => string = above => note("G4", 2, lyric("we", { above })) + note("G4", 2, lyric("sing", { above }));
        for (const [what, first, above] of [
            ["from above to below", held(true), false], ["from below to above", held(false), true],
            ["from above to another voice below", held(true, 2), false], ["from below to another voice above", held(false, 2), true]
        ] as [string, string, boolean][]) {
            await render([first, sung(above), newSystem + sung(above)]);
            const lines: DOMRect[] = boxes(".osmd-extender");
            expect(lines.length, `${what}: lines`).to.equal(1);
            expect(lines[0].right, `${what}: the end of the line`).to.be.lessThan(lyricBox("we").x);
        }
    });

    it("doesn't link the syllables of words above with those below", async () => {
        // both voices leave a word open, which links the syllables of a staff over its voices (RelinkLyricWordsAcrossVoices)
        await render([
            note("G5", 2, lyric("Hal", { syllabic: "begin" })) + note("G5", 2) + backup +
                note("C4", 2, "", 2) + note("C4", 2, lyric("men", { above: false, syllabic: "end" }), 2),
            note("G5", 2) + note("G5", 2, lyric("lo", { syllabic: "end" })) + backup +
                note("C4", 2, lyric("a", { above: false, syllabic: "begin" }), 2) + note("C4", 2, "", 2)
        ]);
        const words: string[] = osmd.GraphicSheet.MeasureList.flatMap(([measure]) => measure.staffEntries).flatMap(({ LyricsEntries }) => LyricsEntries)
            .map(({ LyricsEntry: { Text, Word } }): string => `${Text}: ${Word?.Syllables.map((syllable): string => syllable.Text).join("-")}`);
        expect(words).to.deep.equal(["Hal: Hal-lo", "men: undefined", "a: a", "lo: Hal-lo"]);
        expect(boxes(".osmd-dash").length, "dashes").to.be.greaterThan(0);
        expect(boxes(".osmd-dash").every(({ bottom }: DOMRect): boolean => bottom < staffTop()), "all are above the staff").to.equal(true);
    });

    it("links the syllables on each side when both voices change sides within a word", async () => {
        await render([
            note("G5", 2, lyric("sun", { syllabic: "begin" })) + note("G5", 2, lyric("ter", { above: false, syllabic: "end" })) + backup +
                note("C4", 2, lyric("wa", { above: false, syllabic: "begin" }), 2) + note("C4", 2, lyric("set", { syllabic: "end" }), 2)
        ]);
        const words: string[] = osmd.GraphicSheet.MeasureList[0][0].staffEntries[0].LyricsEntries
            .map(({ LyricsEntry: { Word } }): string => Word?.Syllables.map((syllable): string => syllable.Text).join("-"));
        expect(words).to.deep.equal(["sun-set", "wa-ter"]);
        expect(boxes(".osmd-dash").map(({ bottom }: DOMRect): boolean => bottom < staffTop()), "a dash above and one below")
            .to.have.members([true, false]);
    });

    it("takes a syllable out of its old word when only the words above are linked again", async () => {
        await osmd.load(scoreOf([[
            note("G5", 1, lyric("sun", { syllabic: "begin" })) + note("G5", 1, lyric("ter", { above: false, syllabic: "end" })) +
                note("G5", 2, lyric("on", { above: false })) + backup +
                note("C4", 1, "", 2) + note("C4", 1, lyric("set", { syllabic: "end" }), 2) + note("C4", 2, "", 2)
        ]]));
        osmd.render();
        const words: string[] = osmd.GraphicSheet.MeasureList[0][0].staffEntries.flatMap(({ LyricsEntries }) => LyricsEntries)
            .map(({ LyricsEntry: { Text, Word, SyllableIndex } }): string =>
                `${Text}: ${Word?.Syllables.map((syllable): string => syllable.Text).join("-")} ${SyllableIndex}`).sort();
        expect(words).to.deep.equal(["on: undefined undefined", "set: sun-set 1", "sun: sun-set 0", "ter: ter 0"]);
    });

    it("draws no dash between syllables of a word on different sides", async () => {
        await render([note("G4", 2, lyric("Glo", { syllabic: "begin" })) + note("G4", 2, lyric("ry", { above: false, syllabic: "end" }))]);
        expect(boxes(".osmd-dash").length).to.equal(0);
    });

    it("keeps a measure repeat written out under an extend line above, whatever is sung below", async () => {
        const second: string = backup + note("C4", 4, lyric("low", { above: false }), 2);
        osmd.EngravingRules.RenderMeasureRepeats = true;
        await render([
            note("G5", 4, lyric("Ah", { extend: true })) + backup + note("C4", 4, "", 2), note("G5", 4) + second,
            "<attributes><measure-style><measure-repeat type=\"start\">1</measure-repeat></measure-style></attributes>" + note("G5", 4) +
                backup + note("C4", 4, "", 2),
            "<attributes><measure-style><measure-repeat type=\"stop\"/></measure-style></attributes>" + note("G5", 4)
        ]);
        expect(osmd.GraphicSheet.MeasureList[2][0].NotesAreAbbreviated).to.equal(false);
    });

    it("doesn't change the Braille export", async () => {
        const outputs: string[] = [];
        for (const above of [true, false]) {
            await osmd.load(scoreOf([[
                note("G5", 1, lyric("Glo", { above, syllabic: "begin" })) +
                    note("A5", 1, lyric("ry", { above, syllabic: "end", extend: true })) + note("G5", 2),
                note("G5", 4, lyric("sing", { above }))
            ]]));
            outputs.push(JSON.stringify(new BrailleConverter().convert(osmd.Sheet, { lyrics: true })));
        }
        expect(outputs[0]).to.contain("lyric: Glo");
        expect(outputs[0]).to.equal(outputs[1]);
    });

    it("doesn't join a word above with the other voice's word below in the Braille export", async () => {
        await osmd.load(scoreOf([[
            note("G5", 1, lyric("Hal", { syllabic: "begin" })) + note("G5", 1) +
                note("G5", 1, lyric("sing", { syllabic: "begin" })) + note("G5", 1, lyric("ing", { syllabic: "end" })) + backup +
                note("C4", 1, "", 2) + note("C4", 1, lyric("men", { above: false, syllabic: "end" }), 2) + note("C4", 2, "", 2)
        ]]));
        const { text } = new BrailleConverter().convert(osmd.Sheet, { lyrics: true });
        expect(text).to.contain(`${textToBraille("Hal")}${BRAILLE_BLANK_CELL}${textToBraille("singing")}`); // was "Halsinging"
    });
});
