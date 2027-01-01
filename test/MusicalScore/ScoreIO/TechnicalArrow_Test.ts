import { expect } from "vitest";
/* eslint-disable @typescript-eslint/no-unused-expressions */
import { MusicSheetReader } from "../../../src/MusicalScore/ScoreIO/MusicSheetReader";
import { MusicSheet } from "../../../src/MusicalScore/MusicSheet";
import { IXmlElement } from "../../../src/Common/FileIO/Xml";
import { Note } from "../../../src/MusicalScore/VoiceData/Note";
import { NoteHeadShape } from "../../../src/MusicalScore/VoiceData/Notehead";
import { NoteEnum } from "../../../src/Common/DataObjects/Pitch";
import { PlacementEnum } from "../../../src/MusicalScore/VoiceData/Expressions/AbstractExpression";
import { ArrowDirection, CircularArrowDirection, TechnicalArrow } from "../../../src/MusicalScore/VoiceData/TechnicalArrow";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { TestUtils } from "../../Util/TestUtils";

describe("Technical arrows", () => {
    function read(filename: string): MusicSheet {
        const doc: Document = (window as any).__xml__[filename];
        expect(doc, filename).to.not.be.undefined;
        return new MusicSheetReader().createMusicSheet(
            new IXmlElement(doc.getElementsByTagName("score-partwise")[0]), filename);
    }

    function arrowsOf(sheet: MusicSheet): TechnicalArrow[] {
        const arrows: TechnicalArrow[] = [];
        for (const measure of sheet.SourceMeasures) {
            for (const container of measure.VerticalSourceStaffEntryContainers) {
                for (const staffEntry of container.StaffEntries) {
                    if (!staffEntry) {
                        continue;
                    }
                    for (const voiceEntry of staffEntry.VoiceEntries) {
                        for (const note of voiceEntry.Notes) {
                            arrows.push(...note.TechnicalArrows);
                        }
                    }
                }
            }
        }
        return arrows;
    }

    it("reads arrow-direction, circular-arrow, placement and smufl, and skips an unknown direction", () => {
        const sheet: MusicSheet = read("test/data/test_technical_arrow.musicxml");
        const arrows: TechnicalArrow[] = arrowsOf(sheet);
        const directions: (ArrowDirection | CircularArrowDirection)[] = arrows.map(
            (arrow: TechnicalArrow) => arrow.circular ?? arrow.direction);
        expect(directions).to.deep.equal([
            ArrowDirection.Down,
            ArrowDirection.Up,
            ArrowDirection.Left,
            ArrowDirection.Right,
            ArrowDirection.Northwest,
            ArrowDirection.Northeast,
            ArrowDirection.Southeast,
            ArrowDirection.Southwest,
            ArrowDirection.LeftRight,
            ArrowDirection.UpDown,
            ArrowDirection.NorthwestSoutheast,
            ArrowDirection.NortheastSouthwest,
            CircularArrowDirection.Clockwise,
            CircularArrowDirection.Anticlockwise,
            ArrowDirection.Down,
            ArrowDirection.Up,
        ]);
        expect(arrows[0].placement).to.equal(PlacementEnum.Above);
        expect(arrows[0].smufl).to.equal("guitarStrumDown");
        expect(arrows[0].sourceNote).to.be.instanceOf(Note);
        expect(arrows[0].sourceNote.Notehead?.Shape).to.equal(NoteHeadShape.X);
        expect(arrows[14].placement).to.equal(PlacementEnum.Below);
        expect(arrows[15].sourceNote.Pitch.FundamentalNote).to.equal(NoteEnum.E);
    });

    /** The staff the arrow is drawn on (each staff measure is its own .vf-measure). */
    function staffRect(arrow: Element): DOMRect {
        const stave: Element = arrow.closest(".vf-measure")?.querySelector(".vf-stave");
        expect(stave, "the arrow's staff").to.not.equal(null);
        return stave.getBoundingClientRect();
    }

    /** Fill of the arrowhead and stroke of the shaft, as the browser paints them. */
    function paintOf(arrow: Element): { fill: string, stroke: string } {
        const paths: SVGPathElement[] = Array.from(arrow.querySelectorAll("path"));
        const head: SVGPathElement = paths.find((path: SVGPathElement): boolean => {
            const fill: string = getComputedStyle(path).fill;
            return fill !== "none" && fill !== "rgba(0, 0, 0, 0)";
        });
        const shaft: SVGPathElement = paths.find((path: SVGPathElement): boolean => getComputedStyle(path).stroke !== "none");
        return {
            fill: head ? getComputedStyle(head).fill : "",
            stroke: shaft ? getComputedStyle(shaft).stroke : "",
        };
    }

    it("draws an arrow for every direction it read", async () => {
        const div: HTMLElement = TestUtils.getDivElement(document);
        div.style.width = "1200px";
        const osmd: OpenSheetMusicDisplay = new OpenSheetMusicDisplay(div, { autoResize: false, backend: "svg" });
        const xml: string = new XMLSerializer().serializeToString(TestUtils.getScore("test_technical_arrow.musicxml"));
        await osmd.load(xml);
        osmd.render();
        const arrows: SVGGraphicsElement[] = Array.from(div.querySelectorAll(".vf-technicalarrow"));
        expect(arrows.length).to.equal(16);
        for (const arrow of arrows) {
            const box: DOMRect = arrow.getBBox();
            // A vertical arrow is only as wide as its head; a horizontal one only as tall.
            expect(Math.max(box.width, box.height)).to.be.greaterThan(12);
            expect(Math.min(box.width, box.height)).to.be.greaterThan(4);
        }
        // arrows[0] is placement="above"; arrows[14] is the only placement="below" (see the read test).
        const above: DOMRect = arrows[0].getBoundingClientRect();
        const below: DOMRect = arrows[14].getBoundingClientRect();
        expect(above.bottom, "an above arrow sits above the staff").to.be.lessThan(staffRect(arrows[0]).top);
        expect(below.top, "a below arrow sits below the staff").to.be.greaterThan(staffRect(arrows[14]).bottom);

        // The head of a circular arrow is at the end of its arc: on the left for clockwise, on the right for anticlockwise.
        for (const [index, side] of [[12, -1], [13, 1]]) {
            const [arc, head]: DOMRect[] = Array.from(arrows[index].querySelectorAll("path")).map((path) => path.getBBox());
            const headX: number = head.x + head.width / 2 - (arc.x + arc.width / 2);
            const headY: number = head.y + head.height / 2;
            expect(headX * side, "side of the circular arrow's head").to.be.greaterThan(arc.width / 4);
            expect(headY, "the head is beside the arc, not below it").to.be.lessThan(arc.y + arc.height);
        }

        osmd.setOptions({ darkMode: true });
        osmd.render();
        for (const arrow of div.querySelectorAll(".vf-technicalarrow")) {
            const paint: { fill: string, stroke: string } = paintOf(arrow);
            expect(paint.fill, "dark mode arrowhead").to.equal("rgb(255, 255, 255)");
            expect(paint.stroke, "dark mode shaft").to.equal("rgb(255, 255, 255)");
        }
    });

    it("draws one arrow on each TAB note, and a colored note's arrow takes the note's color", async () => {
        const div: HTMLElement = TestUtils.getDivElement(document);
        div.style.width = "900px";
        const osmd: OpenSheetMusicDisplay = new OpenSheetMusicDisplay(div, { autoResize: false, backend: "svg" });
        const xml: string = new XMLSerializer().serializeToString(TestUtils.getScore("test_technical_arrow_tab.musicxml"));
        await osmd.load(xml);
        osmd.render();
        const tabArrows: SVGGraphicsElement[] = Array.from(div.querySelectorAll(".vf-tabnote .vf-technicalarrow"));
        const staveArrows: SVGGraphicsElement[] = Array.from(div.querySelectorAll(".vf-stavenote .vf-technicalarrow"));
        // Four notes on each staff. A second createTechnicalArrows() would draw eight on the TAB staff.
        expect(tabArrows, "one arrow per TAB note").to.have.length(4);
        expect(staveArrows, "one arrow per notation note").to.have.length(4);
        // The third note of each staff is placement="below".
        for (const arrow of [staveArrows[2], tabArrows[2]]) {
            const box: DOMRect = arrow.getBoundingClientRect();
            expect(box.top, "the below arrow sits below its staff").to.be.greaterThan(staffRect(arrow).bottom);
        }
        const paints: { fill: string, stroke: string }[] = staveArrows.map(paintOf);
        expect(paints.filter((paint) => paint.fill === "rgb(255, 0, 0)"), "the colored note's arrow").to.have.length(1);
        expect(paints.filter((paint) => paint.fill === "rgb(0, 0, 0)"), "the other notation arrows").to.have.length(3);
        expect(paints[3].stroke, "the colored note's shaft").to.equal("rgb(255, 0, 0)");
    });
});
