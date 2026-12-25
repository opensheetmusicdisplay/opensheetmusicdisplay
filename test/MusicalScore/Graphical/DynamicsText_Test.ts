import { expect } from "vitest";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { MusicSheetCalculator } from "../../../src/MusicalScore/Graphical/MusicSheetCalculator";
import { GraphicalInstantaneousDynamicExpression } from "../../../src/MusicalScore/Graphical/GraphicalInstantaneousDynamicExpression";
import { GraphicalUnknownExpression } from "../../../src/MusicalScore/Graphical/GraphicalUnknownExpression";
import { PlacementEnum } from "../../../src/MusicalScore/VoiceData/Expressions/AbstractExpression";
import { DynamicEnum } from "../../../src/MusicalScore/VoiceData/Expressions/InstantaneousDynamicExpression";
import { MultiExpression } from "../../../src/MusicalScore/VoiceData/Expressions/MultiExpression";
import { FontStyles } from "../../../src/Common/Enums/FontStyles";
import { TestUtils } from "../../Util/TestUtils";

/** Text in a <dynamics> element with a dynamic, e.g. <mp/><other-dynamics>sub.</other-dynamics>, is italic words beside the dynamic. */
describe("Text in a dynamic", () => {
    const note: string = "<note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>";
    const fourNotes: string = note.repeat(4);
    const text: (value: string) => string = (value: string): string => `<other-dynamics>${value}</other-dynamics>`;
    const direction: (content: string, attributes?: string, staff?: number) => string =
        (content: string, attributes: string = "placement=\"below\"", staff?: number): string =>
            `<direction ${attributes}><direction-type><dynamics>${content}</dynamics></direction-type>` +
            `${staff ? `<staff>${staff}</staff>` : ""}</direction>`;

    function score(measures: string[], staves: number = 1): Document {
        const clefs: string = staves === 2 ? "<staves>2</staves><clef number=\"1\"><sign>G</sign><line>2</line></clef>" +
            "<clef number=\"2\"><sign>F</sign><line>4</line></clef>" : "<clef><sign>G</sign><line>2</line></clef>";
        const xml: string = "<score-partwise version=\"4.0\"><part-list><score-part id=\"P1\"><part-name>Music</part-name></score-part>" +
            "</part-list><part id=\"P1\">" + measures.map((content: string, index: number): string =>
                `<measure number="${index + 1}">${index === 0 ?
                    `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>${clefs}</attributes>` : ""}` +
                `${content}</measure>`).join("") + "</part></score-partwise>";
        return new DOMParser().parseFromString(xml, "text/xml");
    }

    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;
    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        container.style.width = "1200px";
        osmd = new OpenSheetMusicDisplay(container, { autoResize: false, backend: "svg" });
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    async function render(measures: string[], staves: number = 1): Promise<void> {
        await osmd.load(score(measures, staves));
        osmd.render();
    }

    /** What the reader made of a measure's expressions on a staff, in the order of the file. */
    function read(measureIndex: number = 0, staffIndex: number = 0): string[] {
        return osmd.Sheet.SourceMeasures[measureIndex].StaffLinkedExpressions[staffIndex].reduce(
            (all: string[], multiExpression: MultiExpression): string[] => {
                if (multiExpression.InstantaneousDynamic) {
                    all.push(`dynamic ${multiExpression.InstantaneousDynamic.DynamicExpression}`);
                }
                return all.concat(multiExpression.UnknownList.map((words): string => `words ${words.Label}`));
            }, []);
    }

    function drawn(staffIndex: number = 0): { marks: GraphicalInstantaneousDynamicExpression[], words: GraphicalUnknownExpression[] } {
        const staffLine: StaffLine = osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines[staffIndex];
        return {
            marks: staffLine.AbstractExpressions.filter((e): boolean => e instanceof GraphicalInstantaneousDynamicExpression) as
                GraphicalInstantaneousDynamicExpression[],
            words: staffLine.AbstractExpressions.filter((e): boolean => e instanceof GraphicalUnknownExpression) as
                GraphicalUnknownExpression[],
        };
    }

    /** Checks that the words are on the dynamic's baseline, right before (-1) or after (1) its box. */
    function expectBeside(words: GraphicalUnknownExpression, mark: GraphicalInstantaneousDynamicExpression, side: -1 | 1): void {
        const w: BoundingBox = words.Label.PositionAndShape;
        const d: BoundingBox = mark.PositionAndShape;
        const wordsBaseline: number = w.RelativePosition.y + MusicSheetCalculator.labelBaselineOffset(words.Label);
        const markBaseline: number = d.RelativePosition.y + mark.Label.PositionAndShape.RelativePosition.y +
            MusicSheetCalculator.labelBaselineOffset(mark.Label);
        expect(wordsBaseline, `"${words.Label.Label.text}" on the dynamic's line`).to.be.closeTo(markBaseline, 0.01);
        if (side < 0) {
            expect(w.RelativePosition.x + w.BorderMarginRight).to.be.closeTo(d.RelativePosition.x + d.BorderMarginLeft, 0.01);
        } else {
            expect(w.RelativePosition.x + w.BorderMarginLeft).to.be.closeTo(d.RelativePosition.x + d.BorderMarginRight, 0.01);
        }
    }

    it("draws text after the dynamic as italic words after it, and reads the playback dynamic", async () => {
        await render([direction("<mp/>" + text("sub."), "placement=\"above\"") + fourNotes]);
        expect(read()).to.deep.equal(["dynamic mp", "words sub."]);
        const { marks, words } = drawn();
        expect(marks[0].InstantaneousDynamic.DynEnum).to.equal(DynamicEnum.mp);
        expect(words[0].Label.Label.fontStyle).to.equal(FontStyles.Italic);
        expect(words[0].Placement).to.equal(PlacementEnum.Above);
        expectBeside(words[0], marks[0], 1);
    });

    it("draws text before the dynamic before it", async () => {
        await render([fourNotes, direction(text("più") + "<f/>") + fourNotes]);
        expect(read(1)).to.deep.equal(["words più", "dynamic f"]);
        const { marks, words } = drawn();
        expect(marks[0].InstantaneousDynamic.DynEnum).to.equal(DynamicEnum.f);
        expectBeside(words[0], marks[0], -1);
    });

    it("draws texts before and after the dynamic each on their side", async () => {
        await render([fourNotes, direction(text("sempre") + "<p/>" + text("dolce")) + fourNotes]);
        expect(read(1)).to.deep.equal(["words sempre", "dynamic p", "words dolce"]);
        const { marks, words } = drawn();
        expectBeside(words[0], marks[0], -1);
        expectBeside(words[1], marks[0], 1);
    });

    it("keeps a long text before the first note inside the staff line", async () => {
        await render([direction(text("molto espressivo e sempre") + "<p/>") + fourNotes]);
        const { marks, words } = drawn();
        const box: BoundingBox = words[0].Label.PositionAndShape;
        expect(box.RelativePosition.x + box.BorderMarginLeft).to.be.at.least(0);
        expect(marks[0].Label.Label.text).to.equal("p");
    });

    it("leaves a text between two dynamics, a text alone and dynamics written as <other-dynamics> in the marking", async () => {
        const markings: [string, string][] = [
            ["<f/>" + text("sub.") + "<p/>", "fsub.p"],
            [text("f con fuoco"), "f con fuoco"],
            [text("cresc."), "cresc."],
            [text("sfffz"), "sfffz"],
            ["<ff/>" + text("z"), "ffz"],
            [text("s") + "<f/>" + text("m") + "<p/>", "sfmp"],
            [text("(") + "<f/>" + text(")"), "(f)"],
            ["<p/>" + text("-"), "p-"],
            [text("sub.") + text("-"), "sub.-"],
            ["<mp/>" + text("") + text(""), "mp"],
        ];
        await render(markings.map(([content]): string => direction(content) + fourNotes));
        markings.forEach(([, marking], index: number) => expect(read(index)).to.deep.equal([`dynamic ${marking}`]));
    });

    const wordsDirection: (value: string, placement?: string) => string = (value: string, placement: string = "below"): string =>
        `<direction placement="${placement}"><direction-type><words>${value}</words></direction-type></direction>`;

    it("keeps the text apart from <words> at the same time", async () => {
        await render([wordsDirection("solo", "above") + direction(text("più") + "<f/>" + text("sub.")) + wordsDirection("legato", "above") + fourNotes]);
        expect(read()).to.deep.equal(["words solo", "words più", "dynamic f", "words sub.", "words legato"]);
        for (const expression of drawn().words) {
            const fromDynamic: boolean = ["più", "sub."].includes(expression.Label.Label.text);
            expect(expression.Placement, expression.Label.Label.text).to.equal(fromDynamic ? PlacementEnum.Below : PlacementEnum.Above);
        }
    });

    it("still combines two dynamics at the same time, and draws a repeated direction once", async () => {
        const marcato: string = direction(text("marcato"));
        await render([
            direction("<ff/>" + text("sub.")) + marcato + fourNotes,
            direction("<ff/>") + direction(text("sub.") + "<p/>") + fourNotes,
            direction("<mp/>" + text("sub.")) + direction("<mp/>" + text("sub.")) + fourNotes,
        ]);
        expect(read(0)).to.deep.equal(["dynamic ff marcato", "words sub."]);
        expect(read(1)).to.deep.equal(["words sub.", "dynamic ff p"]);
        expect(read(2)).to.deep.equal(["dynamic mp", "words sub."]);
    });

    it("keeps the same text on both sides of the dynamic, also after it as <words> before it", async () => {
        await render([
            direction(text("molto") + "<p/>" + text("molto")) + fourNotes,
            wordsDirection("sub.") + direction("<mp/>" + text("sub.")) + fourNotes,
        ]);
        expect(read(0)).to.deep.equal(["words molto", "dynamic p", "words molto"]);
        expect(read(1)).to.deep.equal(["words sub.", "dynamic mp", "words sub."]);
    });

    it("puts the text before a dynamic that follows the end of a hairpin", async () => {
        const wedge: (type: string) => string = (type: string): string =>
            `<direction placement="below"><direction-type><wedge type="${type}"/></direction-type></direction>`;
        await render([wedge("crescendo") + note + note + wedge("stop") + direction(text("più") + "<f/>") + note + note]);
        expect(read()).to.deep.equal(["words più", "dynamic f"]);
    });

    it("splits the text of a dynamic in a note's <notations> too", async () => {
        const notated: string = note.replace("</note>",
            `<notations><dynamics placement="above">${text("sub.")}<mp/>${text("dolce")}</dynamics></notations></note>`);
        await render([note + notated + note + note]);
        expect(read()).to.deep.equal(["words sub.", "dynamic mp", "words dolce"]);
        const { marks, words } = drawn();
        expect(words[0].Placement).to.equal(PlacementEnum.Above);
        expectBeside(words[0], marks[0], -1);
        expectBeside(words[1], marks[0], 1);
    });

    it("keeps the words on the dynamic's staff, in its color", async () => {
        await render([direction("<mp/>" + text("sub."), "placement=\"above\"", 2) + fourNotes +
            "<backup><duration>4</duration></backup>" + fourNotes.replace(/<type>/g, "<staff>2</staff><type>")], 2);
        expect(read(0, 0)).to.deep.equal([]);
        expect(read(0, 1)).to.deep.equal(["dynamic mp", "words sub."]);
        const { marks, words } = drawn(1);
        expectBeside(words[0], marks[0], 1);
        osmd.EngravingRules.applyDefaultColorMusic("#ff0000");
        osmd.render();
        const fill: (content: string) => string = (content: string): string => Array.from(container.querySelectorAll("text"))
            .find((element: SVGTextElement): boolean => element.textContent === content).getAttribute("fill");
        expect(fill("mp")).to.equal("#ff0000");
        expect(fill("sub.")).to.equal("#ff0000");
    });

    it("keeps the text of a dynamic after the same <words> before it", async () => {
        await render([wordsDirection("sub.") + direction(text("sub.") + "<mp/>") + fourNotes]);
        expect(read()).to.deep.equal(["words sub.", "words sub.", "dynamic mp"]);
    });

    it("hides the words with their dynamic on a hidden first staff, but not <words>", async () => {
        await render([direction("<mp/>" + text("sub."), "placement=\"above\"", 1) + wordsDirection("solo", "above") + fourNotes +
            "<backup><duration>4</duration></backup>" + fourNotes.replace(/<type>/g, "<staff>2</staff><type>")], 2);
        osmd.Sheet.Staves[0].Visible = false;
        osmd.render();
        expect(drawn().words.map((words: GraphicalUnknownExpression): string => words.Label.Label.text)).to.deep.equal(["solo"]);
    });

    it("leaves the text under the dynamic with PlaceWordsBesideSameTimeDynamic = false", async () => {
        osmd.EngravingRules.PlaceWordsBesideSameTimeDynamic = false;
        await render([direction("<mp/>" + text("sub.")) + fourNotes]);
        const { marks, words } = drawn();
        expect(marks[0].Label.Label.text).to.equal("mp");
        const w: BoundingBox = words[0].Label.PositionAndShape;
        const d: BoundingBox = marks[0].PositionAndShape;
        expect(w.RelativePosition.y + w.BorderTop).to.be.at.least(d.RelativePosition.y + d.BorderBottom - 0.01);
    });

    it("doesn't ignore a dynamic with text as a repetition with IgnoreRepeatedDynamics, but the plain one after it", async () => {
        osmd.EngravingRules.IgnoreRepeatedDynamics = true;
        await render(["<mp/>", "<mp/>" + text("sub."), "<mp/>", text("sub.") + "<mp/>"].map(
            (content: string): string => direction(content) + fourNotes));
        expect(read(0)).to.deep.equal(["dynamic mp"]);
        expect(read(1)).to.deep.equal(["dynamic mp", "words sub."]);
        expect(read(2)).to.deep.equal([]);
        expect(read(3)).to.deep.equal(["words sub.", "dynamic mp"]);
    });
});
