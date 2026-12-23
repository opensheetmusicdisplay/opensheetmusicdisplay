
import { PointF2D } from "../../Common/DataObjects/PointF2D";
import { GraphicalNote } from "./GraphicalNote";
import { GraphicalCurve } from "./GraphicalCurve";
import { Slur } from "../VoiceData/Expressions/ContinuousExpressions/Slur";
import { PlacementEnum } from "../VoiceData/Expressions/AbstractExpression";
import { EngravingRules } from "./EngravingRules";
import { StaffLine } from "./StaffLine";
import { SkyBottomLineCalculator } from "./SkyBottomLineCalculator";
import { BoundingBox } from "./BoundingBox";
import { Matrix2D } from "../../Common/DataObjects/Matrix2D";
import { LinkedVoice } from "../VoiceData/LinkedVoice";
import { GraphicalVoiceEntry } from "./GraphicalVoiceEntry";
import { GraphicalStaffEntry } from "./GraphicalStaffEntry";
import { GraphicalMeasure } from "./GraphicalMeasure";
import { Fraction } from "../../Common/DataObjects/Fraction";
import { StemDirectionType } from "../VoiceData/VoiceEntry";
import { GraphicalLabel } from "./GraphicalLabel";
import { MusicSystem } from "./MusicSystem";
import { VexFlowGraphicalNote, unitInPixels } from "./VexFlow";
import Vex from "vexflow";
import VF = Vex.Flow;

/** An articulation or an ornament of a slur's start or end note, relative to the staff line: its left and right, and its near and
 *  far edges as distances outward from the staff on the slur's side (see GraphicalSlur.getOutwardExtent()). */
interface ArticulationExtent {
    left: number;
    right: number;
    near: number;
    far: number;
    /** Whether it goes inside the slur also at the slur's start or end note (see GraphicalSlur.getYPastArticulations()). */
    inside: boolean;
}

/** An articulation or an ornament that GraphicalSlur.getYPastArticulations() left outside the slur, at its start or end note. */
interface ArticulationOutside extends ArticulationExtent {
    isStart: boolean;
    /** The Vexflow articulation or ornament, moved beyond the slur by GraphicalSlur.placeArticulationsOutside(). */
    articulation: any;
    /** Its extent as Vexflow draws it now, e.g. after moving it. */
    measure: () => ArticulationExtent;
}

/** While GraphicalSlur.calculateCurve() calculates the curve again past the fingerings of its start and end notes it ran into
 *  (see GraphicalSlur.retryPastEndFingerings()): those fingerings, how far out the curve got before (see
 *  GraphicalSlur.placePastEndFingerings()), and whether it then went beside them (see GraphicalSlur.retryPastBesideFingerings()):
 *  notBeside is undefined while it may, true while the curve is calculated past them after it ran into what is at its ends beside
 *  them (besideDepth: how far), and false when it went beside them again, as it ran in about as deep past them. */
interface FingeringsRunInto {
    start: BoundingBox[];
    end: BoundingBox[];
    furthestOut: number;
    besideDepth?: number;
    notBeside?: boolean;
}

/** An accidental of the chord a slur ends at, relative to the staff line: its left and right, and its far edge as a distance
 *  outward from the staff on the slur's side (see GraphicalSlur.getEndAccidentals()). */
type AccidentalExtent = Pick<ArticulationExtent, "left" | "right" | "far">;

/** While GraphicalSlur.calculateCurve() calculates the curve again with its end further out, past the accidentals of its end note
 *  it ran into (see GraphicalSlur.retryPastEndAccidentals()): those accidentals, how much further out, how many times it went
 *  further, and whether clearObstacles() keeps the curve clear of them, the end being as far out as it goes. */
interface EndPastAccidentals {
    accidentals: AccidentalExtent[];
    shift: number;
    tries: number;
    clearing: boolean;
}

/** A label stacked on the articulations left outside a slur at its start or end note, a fingering or a measure number, which
 *  moves along with them (see GraphicalSlur.placeArticulationsOutside()). */
/** While GraphicalSlur.calculateCurve() calculates the curve again over the measure numbers it ran into, see
 *  GraphicalSlur.retryPastMeasureNumbers(). */
interface PastMeasureNumbers {
    /** The boxes of the numbers it goes over. */
    clearing: BoundingBox[];
    /** The boxes of the numbers it couldn't get over after all: it ignores them, as before. */
    givenUp: BoundingBox[];
}

interface LabelOutside {
    box: BoundingBox;
    isStart: boolean;
    /** Its left and right, relative to the staffline (the box of a measure number is relative to the music system in x, see
     *  MusicSheetCalculator.calculateSingleMeasureNumberPlacement()). */
    left: number;
    right: number;
    /** Whether it is a fingering, not a measure number. */
    isFingering: boolean;
}

export class GraphicalSlur extends GraphicalCurve {
    // private intersection: PointF2D;

    constructor(slur: Slur, rules: EngravingRules) {
        super();
        this.slur = slur;
        this.rules = rules;
    }

    public slur: Slur;
    public staffEntries: GraphicalStaffEntry[] = [];
    public placement: PlacementEnum;
    public graceStart: boolean;
    public graceEnd: boolean;
    private rules: EngravingRules;
    public SVGElement: Node;

    /** The scale of the slur's staff, see Staff.Scale. */
    public get StaffScale(): number {
        return this.staffEntries[0]?.parentMeasure?.ParentStaffLine?.Scale ?? 1;
    }
    /** While calculateCurve() calculates the curve again past the fingerings of its start and end notes it ran into, see
     *  FingeringsRunInto. */
    private fingeringsRunInto: FingeringsRunInto;
    /** The far corners of the articulations of the start and end notes the slur clears, for clearObstacles(), see getYPastArticulations(),
     *  and, half SlurNoteHeadYOffset further in, of the accidentals of its end note once its end is as far out past them as it goes,
     *  see retryPastEndAccidentals(). */
    private articulationCorners: PointF2D[] = [];
    /** The articulations of the start and end notes that getYPastArticulations() left outside the slur, from the note outward,
     *  see placeArticulationsOutside(). */
    private articulationsOutside: ArticulationOutside[] = [];
    /** The fingerings and measure numbers stacked on the articulations left outside the slur, see placeArticulationsOutside(). */
    private labelsOutside: LabelOutside[] = [];
    /** While calculateCurve() calculates the curve again with the slur past every articulation of its start or end note (or both),
     *  see retryPastArticulationsOutside(). */
    private clearingEveryArticulationAt: {start: boolean, end: boolean};
    /** While calculateCurve() calculates the curve again with its end further out, see EndPastAccidentals. */
    private endPastAccidentals: EndPastAccidentals;
    /** While calculateCurve() calculates the curve again over the measure numbers it ran into, see retryPastMeasureNumbers(). */
    private pastMeasureNumbers: PastMeasureNumbers;

    /**
     * Compares the timespan of two Graphical Slurs
     * @param x
     * @param y
     */
    public static Compare (x: GraphicalSlur, y: GraphicalSlur ): number {
        if (x.staffEntries.length < 1) { // x.staffEntries[i] can return undefined in Beethoven Moonlight Sonata sample
            return -1;
        } else if (y.staffEntries.length < 1) {
            return 1;
        }
        const xTimestampSpan: Fraction = Fraction.minus(x.staffEntries[x.staffEntries.length - 1].getAbsoluteTimestamp(),
                                                        x.staffEntries[0].getAbsoluteTimestamp());
        const yTimestampSpan: Fraction = Fraction.minus(y.staffEntries[y.staffEntries.length - 1].getAbsoluteTimestamp(),
                                                        y.staffEntries[0].getAbsoluteTimestamp());

        if (xTimestampSpan.RealValue > yTimestampSpan.RealValue) {
            return 1;
        }

        if (yTimestampSpan.RealValue > xTimestampSpan.RealValue) {
            return -1;
        }

        return 0;
    }

    /**
     *
     * @param rules
     */
    public calculateCurve(rules: EngravingRules): void {
        const staffScale: number = this.StaffScale;

        // single GraphicalSlur means a single Curve, eg each GraphicalSlurObject is meant to be on the same StaffLine
        // a Slur can span more than one GraphicalSlurObjects
        const startStaffEntry: GraphicalStaffEntry = this.staffEntries[0];
        const endStaffEntry: GraphicalStaffEntry = this.staffEntries[this.staffEntries.length - 1];

        // where the Slur (not the graphicalObject) starts and ends (could belong to another StaffLine)
        let slurStartNote: GraphicalNote = startStaffEntry.findGraphicalNoteFromNote(this.slur.StartNote);
        if (!slurStartNote && this.graceStart) {
            slurStartNote = startStaffEntry.findGraphicalNoteFromGraceNote(this.slur.StartNote);
        }
        if (!slurStartNote) {
            slurStartNote = startStaffEntry.findEndTieGraphicalNoteFromNoteWithStartingSlur(this.slur.StartNote, this.slur);
        }
        // a slur that stops on a grace note, e.g. from a trilled note to its termination (a slur that starts on one is drawn by
        //   Vexflow, see VoiceEntry.GraceSlur)
        this.graceEnd = this.slur.EndNote?.ParentVoiceEntry?.IsGrace === true;
        let slurEndNote: GraphicalNote = endStaffEntry.findGraphicalNoteFromNote(this.slur.EndNote);
        if (!slurEndNote && this.graceEnd) {
            slurEndNote = endStaffEntry.findGraphicalNoteFromGraceNote(this.slur.EndNote);
        }

        const staffLine: StaffLine = startStaffEntry.parentMeasure.ParentStaffLine;
        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;

        this.calculatePlacement(skyBottomLineCalculator, staffLine);

        // the Start- and End Reference Points for the Sky-BottomLine
        const startEndPoints: {startX: number, startY: number, endX: number, endY: number} =
            this.calculateStartAndEnd(slurStartNote, slurEndNote, staffLine, rules, skyBottomLineCalculator);

        let startX: number = startEndPoints.startX;
        let endX: number = startEndPoints.endX;
        let startY: number = startEndPoints.startY;
        let endY: number = startEndPoints.endY;
        const pastAccidentals: EndPastAccidentals = this.endPastAccidentals;
        if (pastAccidentals) { // further out, see retryPastEndAccidentals()
            const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
            endY += outward * pastAccidentals.shift;
            if (pastAccidentals.clearing) {
                // clearObstacles() keeps the curve SlurNoteHeadYOffset from the corners: with them half of that further in, it keeps
                //   half of SlurNoteHeadYOffset from the accidentals, like retryPastEndAccidentals()
                const inward: number = rules.SlurNoteHeadYOffset * staffScale / 2;
                this.articulationCorners.push(...pastAccidentals.accidentals.flatMap(({left, right, far}: AccidentalExtent) =>
                    [new PointF2D(left, (far - inward) * outward), new PointF2D(right, (far - inward) * outward)]));
            }
        }
        // from a note to the next one, in this staffline: nothing between them for the curve to clear (see placePastEndFingerings())
        const toNextNote: boolean = this.staffEntries.length === 2 && slurStartNote !== undefined && slurEndNote !== undefined;

        // Degenerate case: start and end point (nearly) coincide, e.g. for a zero-length slur from a malformed
        // file. The curve calculation below would divide 0 by 0 (start-end angle, tangent slopes) and produce
        // NaN control points, ending up as an invalid SVG path - use a collapsed (invisible) curve instead.
        if (Math.abs(endX - startX) < 0.0001 && Math.abs(endY - startY) < 0.0001) {
            this.bezierStartPt = new PointF2D(startX, startY);
            this.bezierStartControlPt = new PointF2D(startX, startY);
            this.bezierEndControlPt = new PointF2D(endX, endY);
            this.bezierEndPt = new PointF2D(endX, endY);
            return;
        }

        const minAngle: number = rules.SlurTangentMinAngle;
        const maxAngle: number = rules.SlurTangentMaxAngle;
        let points: PointF2D[];

        if (this.placement === PlacementEnum.Above) {
            startY -= rules.SlurNoteHeadYOffset * staffScale;
            endY -= rules.SlurNoteHeadYOffset * staffScale;
            const startUpperRight: PointF2D = new PointF2D(this.staffEntries[0].parentMeasure.PositionAndShape.RelativePosition.x
                                                           + this.staffEntries[0].PositionAndShape.RelativePosition.x,
                                                           startY);
            if (slurStartNote) {
                    startUpperRight.x += this.staffEntries[0].PositionAndShape.BorderRight;
            } else  {
                    // continuing Slur from previous StaffLine - must start after last Instruction of first Measure
                    startUpperRight.x = this.staffEntries[0].parentMeasure.beginInstructionsWidth;
            }

            // must also add the GraceStaffEntry's ParentStaffEntry Position
            if (this.graceStart) {
                startUpperRight.x += endStaffEntry.PositionAndShape.RelativePosition.x;
            }

            const endUpperLeft: PointF2D = new PointF2D(this.staffEntries[this.staffEntries.length - 1].parentMeasure.PositionAndShape.RelativePosition.x
                                                        + this.staffEntries[this.staffEntries.length - 1].PositionAndShape.RelativePosition.x,
                                                        endY);
            if (slurEndNote && this.graceEnd) {
                    endUpperLeft.x = this.graceVoiceEntryX(slurEndNote) + slurEndNote.parentVoiceEntry.PositionAndShape.BorderLeft;
            } else if (slurEndNote) {
                    endUpperLeft.x += this.staffEntries[this.staffEntries.length - 1].PositionAndShape.BorderLeft;
            } else if (!this.slur.EndNote) {
                    endUpperLeft.x = this.getUnattachedEndX();
            } else {
                    // Slur continues to next StaffLine - must reach the end of current StaffLine
                    endUpperLeft.x = this.staffEntries[this.staffEntries.length - 1].parentMeasure.PositionAndShape.RelativePosition.x
                    + this.staffEntries[this.staffEntries.length - 1].parentMeasure.PositionAndShape.Size.width;
            }


            // above or beside the fingerings of the start and end notes the curve ran into, see retryPastEndFingerings()
            const start: PointF2D = this.placePastEndFingerings(slurStartNote, true, startX, startY, startUpperRight.x, endX,
                                                                this.fingeringsRunInto?.start, toNextNote);
            const end: PointF2D = this.placePastEndFingerings(slurEndNote, false, endX, endY, endUpperLeft.x, startX,
                                                              this.fingeringsRunInto?.end, toNextNote);
            const beside: boolean = start.x !== startX || end.x !== endX;
            if (beside) { // the sky line points stay between the start and the end
                startUpperRight.x = Math.max(startUpperRight.x, start.x);
                endUpperLeft.x = Math.min(endUpperLeft.x, end.x);
            }
            [startX, startY, endX, endY] = [start.x, start.y, end.x, end.y];
            startUpperRight.y = startY;
            endUpperLeft.y = endY;

            // SkyLinePointsList between firstStaffEntry startUpperRightPoint and lastStaffentry endUpperLeftPoint
            points = this.calculateTopPoints(startUpperRight, endUpperLeft, staffLine, skyBottomLineCalculator);
            const obstacles: PointF2D[] = this.getObstacles(points, skyBottomLineCalculator) // without the point added if there is none
                .concat(this.articulationCorners, this.getMeasureNumberCorners(staffLine));

            if (points.length === 0) {
                const pointF: PointF2D = new PointF2D((endUpperLeft.x - startUpperRight.x) / 2 + startUpperRight.x,
                                                      (endUpperLeft.y - startUpperRight.y) / 2 + startUpperRight.y);
                points.push(pointF);
            }

            // Angle between original x-Axis and Line from Start-Point to End-Point
            const startEndLineAngleRadians: number = (Math.atan((endY - startY) / (endX - startX)));

            // translate origin at Start (positiveY from Bottom to Top => change sign for Y)
            const start2: PointF2D = new PointF2D(0, 0);
            let end2: PointF2D = new PointF2D(endX - startX, -(endY - startY));

            // and Rotate at new Origin startEndLineAngle degrees
                // clockwise/counterclockwise Rotation
                // after Rotation end2.Y must be 0
                // Inverse of RotationMatrix = TransposeMatrix of RotationMatrix
            const rotationMatrix: Matrix2D = Matrix2D.getRotationMatrix(startEndLineAngleRadians);
            const transposeMatrix: Matrix2D = rotationMatrix.getTransposeMatrix();
            end2 = rotationMatrix.vectorMultiplication(end2);
            const transformedPoints: PointF2D[] = this.calculateTranslatedAndRotatedPointListAbove(points, startX, startY, rotationMatrix);

            // calculate tangent Lines maximum Slopes between StartPoint and EndPoint to all Points in SkyLine
                // and tangent Lines characteristica
            const startLineSlope: number = this.calculateMaxLeftSlope(transformedPoints, start2, end2);
            const endLineSlope: number = this.calculateMaxRightSlope(transformedPoints, start2, end2);
            const startLineD: number = start2.y - start2.x * startLineSlope;
            const endLineD: number = end2.y - end2.x * endLineSlope;

            // calculate IntersectionPoint of the 2 Lines
                // if same Slope, then Point.X between Start and End and Point.Y fixed
            const intersectionPoint: PointF2D = new PointF2D();
            let sameSlope: boolean = false;
            if (Math.abs(Math.abs(startLineSlope) - Math.abs(endLineSlope)) < 0.0001) {
                intersectionPoint.x = end2.x / 2;
                intersectionPoint.y = 0;
                sameSlope = true;
            } else {
                intersectionPoint.x = (endLineD - startLineD) / (startLineSlope - endLineSlope);
                intersectionPoint.y = startLineSlope * intersectionPoint.x + startLineD;
            }

            // calculate HeightWidthRatio between the MaxYpoint (from the points between StartPoint and EndPoint)
            // and the X-distance from StartPoint to EndPoint
            const heightWidthRatio: number = this.calculateHeightWidthRatio(end2.x, transformedPoints);

            // Shift start- or endPoint and corresponding controlPoint away from note, if needed:
            // e.g. if there is a close object creating a high slope, better shift it away to reduce the slope:
            // idea is to compare the half heightWidthRatio of the bounding box of the skyline points with the slope (which is also a ratio: k/1)
            // if the slope is greater than the half heightWidthRatio (which will 99% be the case),
            // then add a y-offset to reduce the slope to the same value as the half heightWidthRatio of the bounding box
            const startYOffset: number = 0;
            const endYOffset: number = 0;
            /*if (Math.abs(heightWidthRatio) > 0.001) {
                // 1. start side:
                const startSlopeRatio: number = Math.abs(startLineSlope / (heightWidthRatio * 2));
                const maxLeftYOffset: number = Math.abs(startLineSlope);
                startYOffset = Math.max(0, maxLeftYOffset * (Math.min(10, startSlopeRatio - 1) / 10));
                // slope has to be adapted now due to the y-offset:
                startLineSlope -= startYOffset;

                // 2. end side:
                const endSlopeRatio: number = Math.abs(endLineSlope / (heightWidthRatio * 2));
                const maxRightYOffset: number = Math.abs(endLineSlope);
                endYOffset = Math.max(0, maxRightYOffset * (Math.min(10, endSlopeRatio - 1) / 10));
                // slope has to be adapted now due to the y-offset:
                endLineSlope += endYOffset;
            }*/



            // calculate tangent Lines Angles
                // (using the calculated Slopes and the Ratio from the IntersectionPoint's distance to the MaxPoint in the SkyLine)
            let startAngle: number = minAngle;
            let endAngle: number = -minAngle;
            // if the calculated Slopes (start and end) are equal, then Angles have fixed values
            if (!sameSlope) {
                const result: {startAngle: number, endAngle: number} =
                    this.calculateAngles(minAngle, startLineSlope, endLineSlope, maxAngle);
                startAngle = result.startAngle;
                endAngle = result.endAngle;
            }

            // calculate Curve's Control Points
            const controlPoints: {startControlPoint: PointF2D, endControlPoint: PointF2D} =
                this.calculateControlPoints(end2.x, startAngle, endAngle, transformedPoints, heightWidthRatio, startY, endY);
            this.clearObstacles(controlPoints.startControlPoint, controlPoints.endControlPoint, end2.x,
                                this.calculateTranslatedAndRotatedPointListAbove(obstacles, startX, startY, rotationMatrix),
                                this.getFingeringCorners().map(corners =>
                                    this.calculateTranslatedAndRotatedPointListAbove(corners, startX, startY, rotationMatrix)));

            let startControlPoint: PointF2D = controlPoints.startControlPoint;
            let endControlPoint: PointF2D = controlPoints.endControlPoint;

            // transform ControlPoints to original Coordinate System
                // (rotate back and translate back)
            startControlPoint = transposeMatrix.vectorMultiplication(startControlPoint);
            startControlPoint.x += startX;
            startControlPoint.y = -startControlPoint.y + startY;
            endControlPoint = transposeMatrix.vectorMultiplication(endControlPoint);
            endControlPoint.x += startX;
            endControlPoint.y = -endControlPoint.y + startY;
            // middleControlPoint.x = (startControlPoint.x + endControlPoint.x) / 2;
            // middleControlPoint.y = (startControlPoint.y + endControlPoint.y) / 2 + 1.0;

            /* for DEBUG only */
            // this.intersection = transposeMatrix.vectorMultiplication(intersectionPoint);
            // this.intersection.x += startX;
            // this.intersection.y = -this.intersection.y + startY;
            /* for DEBUG only */

            // set private members
            this.bezierStartPt = new PointF2D(startX, startY - startYOffset);
            this.bezierStartControlPt = new PointF2D(startControlPoint.x, startControlPoint.y - startYOffset);
            this.bezierEndControlPt = new PointF2D(endControlPoint.x, endControlPoint.y - endYOffset);
            this.bezierEndPt = new PointF2D(endX, endY - endYOffset);

            const passedClose: {start: boolean, end: boolean} = this.keepPassedArticulationsInside();
            // the measure numbers first: given up on, the curve is calculated as if it hadn't tried, see retryPastMeasureNumbers()
            if (this.retryPastMeasureNumbers(rules, staffLine) ||
                this.retryPastArticulationsOutside(rules, passedClose) ||
                this.retryPastEndFingerings(rules, slurStartNote, slurEndNote, startUpperRight.x, endUpperLeft.x) ||
                this.retryPastBesideFingerings(rules, staffLine, beside, startUpperRight.x, endUpperLeft.x) ||
                this.retryPastEndAccidentals(rules, slurEndNote)) {
                return;
            }
            this.placeArticulationsOutside(staffLine);

            // calculate slur Curvepoints and update Skyline
            const length: number = staffLine.SkyLine.length;
            const startIndex: number = skyBottomLineCalculator.getLeftIndexForPointX(this.bezierStartPt.x, length);
            const endIndex: number = skyBottomLineCalculator.getLeftIndexForPointX(this.bezierEndPt.x, length);
            const distance: number = this.bezierEndPt.x - this.bezierStartPt.x;
            const samplingUnit: number = skyBottomLineCalculator.SamplingUnit;
            for (let i: number = startIndex; i < endIndex; i++) {
                // get the right distance ratio and index on the curve
                const diff: number = i / samplingUnit - this.bezierStartPt.x;
                const curvePoint: PointF2D = this.calculateCurvePointAtIndex(Math.abs(diff) / distance);

                // update left- and rightIndex for better accuracy
                let index: number = skyBottomLineCalculator.getLeftIndexForPointX(curvePoint.x, length);
                // update SkyLine with final slur curve:
                if (index >= startIndex) {
                    staffLine.SkyLine[index] = Math.min(staffLine.SkyLine[index], curvePoint.y);
                }
                index++;
                if (index < length) {
                    staffLine.SkyLine[index] = Math.min(staffLine.SkyLine[index], curvePoint.y);
                }
            }
        } else {
            startY += rules.SlurNoteHeadYOffset * staffScale;
            endY += rules.SlurNoteHeadYOffset * staffScale;

            // firstStaffEntry startLowerRightPoint and lastStaffentry endLowerLeftPoint
            const startLowerRight: PointF2D = new PointF2D(this.staffEntries[0].parentMeasure.PositionAndShape.RelativePosition.x
                                                           + this.staffEntries[0].PositionAndShape.RelativePosition.x,
                                                           startY);
            if (slurStartNote) {
                startLowerRight.x += this.staffEntries[0].PositionAndShape.BorderRight;
            } else {
                // continuing Slur from previous StaffLine - must start after last Instruction of first Measure
                startLowerRight.x = this.staffEntries[0].parentMeasure.beginInstructionsWidth;
            }

            // must also add the GraceStaffEntry's ParentStaffEntry Position
            if (this.graceStart) {
                startLowerRight.x += endStaffEntry.PositionAndShape.RelativePosition.x;
            }
            const endLowerLeft: PointF2D = new PointF2D(this.staffEntries[this.staffEntries.length - 1].parentMeasure.PositionAndShape.RelativePosition.x
                                                        + this.staffEntries[this.staffEntries.length - 1].PositionAndShape.RelativePosition.x,
                                                        endY);
            if (slurEndNote && this.graceEnd) {
                endLowerLeft.x = this.graceVoiceEntryX(slurEndNote) + slurEndNote.parentVoiceEntry.PositionAndShape.BorderLeft;
            } else if (slurEndNote) {
                endLowerLeft.x += this.staffEntries[this.staffEntries.length - 1].PositionAndShape.BorderLeft;
            } else if (!this.slur.EndNote) {
                endLowerLeft.x = this.getUnattachedEndX();
            } else {
                // Slur continues to next StaffLine - must reach the end of current StaffLine
                endLowerLeft.x = this.staffEntries[this.staffEntries.length - 1].parentMeasure.PositionAndShape.RelativePosition.x
                    + this.staffEntries[this.staffEntries.length - 1].parentMeasure.PositionAndShape.Size.width;
            }


            // below or beside the fingerings of the start and end notes the curve ran into, see retryPastEndFingerings()
            const start: PointF2D = this.placePastEndFingerings(slurStartNote, true, startX, startY, startLowerRight.x, endX,
                                                                this.fingeringsRunInto?.start, toNextNote);
            const end: PointF2D = this.placePastEndFingerings(slurEndNote, false, endX, endY, endLowerLeft.x, startX,
                                                              this.fingeringsRunInto?.end, toNextNote);
            const beside: boolean = start.x !== startX || end.x !== endX;
            if (beside) { // the sky line points stay between the start and the end
                startLowerRight.x = Math.max(startLowerRight.x, start.x);
                endLowerLeft.x = Math.min(endLowerLeft.x, end.x);
            }
            [startX, startY, endX, endY] = [start.x, start.y, end.x, end.y];
            startLowerRight.y = startY;
            endLowerLeft.y = endY;

            // BottomLinePointsList between firstStaffEntry startLowerRightPoint and lastStaffentry endLowerLeftPoint
            points = this.calculateBottomPoints(startLowerRight, endLowerLeft, staffLine, skyBottomLineCalculator);
            // without the point added if there is none, nor the bare staff, which calculateBottomPoints() keeps
            const obstacles: PointF2D[] = this.getObstacles(points.filter(point => point.y !== staffLine.BottomLineOffset),
                                                            skyBottomLineCalculator).concat(this.articulationCorners);

            if (points.length === 0) {
                const pointF: PointF2D = new PointF2D((endLowerLeft.x - startLowerRight.x) / 2 + startLowerRight.x,
                                                      (endLowerLeft.y - startLowerRight.y) / 2 + startLowerRight.y);
                points.push(pointF);
            }

            // Angle between original x-Axis and Line from Start-Point to End-Point
            const startEndLineAngleRadians: number = Math.atan((endY - startY) / (endX - startX));
            // translate origin at Start
            const start2: PointF2D = new PointF2D(0, 0);
            let end2: PointF2D = new PointF2D(endX - startX, endY - startY);

            // and Rotate at new Origin startEndLineAngle degrees
            // clockwise/counterclockwise Rotation
            // after Rotation end2.Y must be 0
            // Inverse of RotationMatrix = TransposeMatrix of RotationMatrix
            const rotationMatrix: Matrix2D = Matrix2D.getRotationMatrix(-startEndLineAngleRadians);
            const transposeMatrix: Matrix2D = rotationMatrix.getTransposeMatrix();
            end2 = rotationMatrix.vectorMultiplication(end2);
            const transformedPoints: PointF2D[] = this.calculateTranslatedAndRotatedPointListBelow(points, startX, startY, rotationMatrix);

            // calculate tangent Lines maximum Slopes between StartPoint and EndPoint to all Points in BottomLine
            // and tangent Lines characteristica
            const startLineSlope: number = this.calculateMaxLeftSlope(transformedPoints, start2, end2);
            const endLineSlope: number = this.calculateMaxRightSlope(transformedPoints, start2, end2);
            const startLineD: number = start2.y - start2.x * startLineSlope;
            const endLineD: number = end2.y - end2.x * endLineSlope;

            // calculate IntersectionPoint of the 2 Lines
            // if same Slope, then Point.X between Start and End and Point.Y fixed
            const intersectionPoint: PointF2D = new PointF2D();
            let sameSlope: boolean = false;
            if (Math.abs(Math.abs(startLineSlope) - Math.abs(endLineSlope)) < 0.0001) {
                intersectionPoint.x = end2.x / 2;
                intersectionPoint.y = 0;
                sameSlope = true;
            } else {
                intersectionPoint.x = (endLineD - startLineD) / (startLineSlope - endLineSlope);
                intersectionPoint.y = startLineSlope * intersectionPoint.x + startLineD;
            }

            // calculate HeightWidthRatio between the MaxYpoint (from the points between StartPoint and EndPoint)
            // and the X-distance from StartPoint to EndPoint
            const heightWidthRatio: number = this.calculateHeightWidthRatio(end2.x, transformedPoints);

            // Shift start- or endPoint and corresponding controlPoint away from note, if needed:
            // e.g. if there is a close object creating a high slope, better shift it away to reduce the slope:
            // idea is to compare the half heightWidthRatio of the bounding box of the skyline points with the slope (which is also a ratio: k/1)
            // if the slope is greater than the half heightWidthRatio (which will 99% be the case),
            // then add a y-offset to reduce the slope to the same value as the half heightWidthRatio of the bounding box
            const startYOffset: number = 0;
            const endYOffset: number = 0;
            /*if (Math.abs(heightWidthRatio) > 0.001) {
                // 1. start side:
                const startSlopeRatio: number = Math.abs(startLineSlope / (heightWidthRatio * 2));
                const maxLeftYOffset: number = Math.abs(startLineSlope);
                startYOffset = Math.max(0, maxLeftYOffset * (Math.min(10, startSlopeRatio - 1) / 10));
                // slope has to be adapted now due to the y-offset:
                startLineSlope -= startYOffset;
                // 2. end side:
                const endSlopeRatio: number = Math.abs(endLineSlope / (heightWidthRatio * 2));
                const maxRightYOffset: number = Math.abs(endLineSlope);
                endYOffset = Math.max(0, maxRightYOffset * (Math.min(10, endSlopeRatio - 1) / 10));
                // slope has to be adapted now due to the y-offset:
                endLineSlope += endYOffset;
            } */

            // calculate tangent Lines Angles
            // (using the calculated Slopes and the Ratio from the IntersectionPoint's distance to the MaxPoint in the SkyLine)
            let startAngle: number = minAngle;
            let endAngle: number = -minAngle;
            // if the calculated Slopes (start and end) are equal, then Angles have fixed values
            if (!sameSlope) {
                const result: {startAngle: number, endAngle: number} =
                    this.calculateAngles(minAngle, startLineSlope, endLineSlope, maxAngle);
                startAngle = result.startAngle;
                endAngle = result.endAngle;
            }

            // calculate Curve's Control Points
            const controlPoints: {startControlPoint: PointF2D, endControlPoint: PointF2D} =
                this.calculateControlPoints(end2.x, startAngle, endAngle, transformedPoints, heightWidthRatio, startY, endY);
            this.clearObstacles(controlPoints.startControlPoint, controlPoints.endControlPoint, end2.x,
                                this.calculateTranslatedAndRotatedPointListBelow(obstacles, startX, startY, rotationMatrix),
                                this.getFingeringCorners().map(corners =>
                                    this.calculateTranslatedAndRotatedPointListBelow(corners, startX, startY, rotationMatrix)));
            let startControlPoint: PointF2D = controlPoints.startControlPoint;
            let endControlPoint: PointF2D = controlPoints.endControlPoint;

            // transform ControlPoints to original Coordinate System
            // (rotate back and translate back)
            startControlPoint = transposeMatrix.vectorMultiplication(startControlPoint);
            startControlPoint.x += startX;
            startControlPoint.y += startY;
            endControlPoint = transposeMatrix.vectorMultiplication(endControlPoint);
            endControlPoint.x += startX;
            endControlPoint.y += startY;

            // set private members
            this.bezierStartPt = new PointF2D(startX, startY + startYOffset);
            this.bezierStartControlPt = new PointF2D(startControlPoint.x, startControlPoint.y + startYOffset);
            this.bezierEndControlPt = new PointF2D(endControlPoint.x, endControlPoint.y + endYOffset);
            this.bezierEndPt = new PointF2D(endX, endY + endYOffset);

            /* for DEBUG only */
            // this.intersection = transposeMatrix.vectorMultiplication(intersectionPoint);
            // this.intersection.x += startX;
            // this.intersection.y += startY;
            /* for DEBUG only */

            const passedClose: {start: boolean, end: boolean} = this.keepPassedArticulationsInside();
            if (this.retryPastArticulationsOutside(rules, passedClose) ||
                this.retryPastEndFingerings(rules, slurStartNote, slurEndNote, startLowerRight.x, endLowerLeft.x) ||
                this.retryPastBesideFingerings(rules, staffLine, beside, startLowerRight.x, endLowerLeft.x) ||
                this.retryPastEndAccidentals(rules, slurEndNote)) {
                return;
            }
            this.placeArticulationsOutside(staffLine);

            // calculate CurvePoints
            const length: number = staffLine.BottomLine.length;
            const startIndex: number = skyBottomLineCalculator.getLeftIndexForPointX(this.bezierStartPt.x, length);
            const endIndex: number = skyBottomLineCalculator.getLeftIndexForPointX(this.bezierEndPt.x, length);
            const distance: number = this.bezierEndPt.x - this.bezierStartPt.x;
            const samplingUnit: number = skyBottomLineCalculator.SamplingUnit;
            for (let i: number = startIndex; i < endIndex; i++) {
                // get the right distance ratio and index on the curve
                const diff: number = i / samplingUnit - this.bezierStartPt.x;
                const curvePoint: PointF2D = this.calculateCurvePointAtIndex(Math.abs(diff) / distance);

                // update start- and endIndex for better accuracy
                let index: number = skyBottomLineCalculator.getLeftIndexForPointX(curvePoint.x, length);
                // update BottomLine with final slur curve:
                if (index >= startIndex) {
                    staffLine.BottomLine[index] = Math.max(staffLine.BottomLine[index], curvePoint.y);
                }
                index++;
                if (index < length) {
                    staffLine.BottomLine[index] = Math.max(staffLine.BottomLine[index], curvePoint.y);
                }
            }
        }
    }


    /**
     * Calculates the bezier curve for a slur that crosses between two staves (e.g. left hand to right hand),
     * where the start and end notes lie on different stafflines that are stacked vertically within the same
     * MusicSystem. Unlike [[calculateCurve]], this runs at draw time, because it needs the final vertical
     * positions of both stafflines, which aren't fixed until the system Y-layout (after calculateSlurs()).
     *
     * The resulting bezier points are stored relative to the start note's staffline, so the regular drawSlur()
     * (which adds that staffline's absolute position) renders them at the correct absolute location.
     * @returns true if the curve was calculated and can be drawn, false otherwise (e.g. missing notes, or the
     * two staves are not in the same MusicSystem - a cross-staff plus cross-system slur is not supported).
     */
    public calculateCurveCrossStaff(rules: EngravingRules): boolean {
        const slurStartNote: GraphicalNote = rules.GNote(this.slur.StartNote);
        const slurEndNote: GraphicalNote = rules.GNote(this.slur.EndNote);
        if (!slurStartNote || !slurEndNote) {
            return false;
        }
        const startStaffLine: StaffLine = slurStartNote.parentVoiceEntry?.parentStaffEntry?.parentMeasure?.ParentStaffLine;
        const endStaffLine: StaffLine = slurEndNote.parentVoiceEntry?.parentStaffEntry?.parentMeasure?.ParentStaffLine;
        if (!startStaffLine || !endStaffLine) {
            return false;
        }
        // Only handle staves stacked within the same MusicSystem (the regular cross-staff case).
        if (startStaffLine.ParentMusicSystem !== endStaffLine.ParentMusicSystem) {
            return false;
        }
        // The bow takes the larger scale, as a cross-staff beam does (VexFlowMeasure.getCrossStaffBeamScale()).
        //   Each tip takes its own note's staff scale.
        const bowScale: number = Math.max(startStaffLine.Scale, endStaffLine.Scale);
        const startScale: number = startStaffLine.Scale;
        const endScale: number = endStaffLine.Scale;
        const systemBox: BoundingBox = startStaffLine.ParentMusicSystem.PositionAndShape;

        // notehead positions of both notes, relative to the common MusicSystem
        const startPos: PointF2D = this.positionRelativeToBox(slurStartNote.PositionAndShape, systemBox);
        const endPos: PointF2D = this.positionRelativeToBox(slurEndNote.PositionAndShape, systemBox);

        // Express everything relative to the start note's staffline, since drawSlur() adds that staffline's
        // absolute position to the bezier points.
        const staffLineOffset: PointF2D = startStaffLine.PositionAndShape.RelativePosition;
        const startX: number = startPos.x - staffLineOffset.x;
        const endX: number = endPos.x - staffLineOffset.x;
        const startNoteY: number = startPos.y - staffLineOffset.y;
        const endNoteY: number = endPos.y - staffLineOffset.y;

        // The staff higher up on the page has the smaller y value.
        const endStaffAbove: boolean =
            endStaffLine.PositionAndShape.RelativePosition.y < startStaffLine.PositionAndShape.RelativePosition.y;

        const startNoteHeadHalfHeight: number = 0.5 * startScale;
        const startYGap: number = rules.SlurNoteHeadYOffset * startScale;
        const endNoteHeadHalfHeight: number = 0.5 * endScale;
        const endYGap: number = rules.SlurNoteHeadYOffset * endScale;
        let startY: number;
        let endY: number;
        if (endStaffAbove) {
            // slur leaves the lower (start) note upwards and reaches the higher (end) note from below
            startY = startNoteY - startNoteHeadHalfHeight - startYGap;
            endY = endNoteY + endNoteHeadHalfHeight + endYGap;
            this.placement = PlacementEnum.Above;
        } else {
            startY = startNoteY + startNoteHeadHalfHeight + startYGap;
            endY = endNoteY - endNoteHeadHalfHeight - endYGap;
            this.placement = PlacementEnum.Below;
        }

        // The curve bows out (vertically) from the line connecting the two notes.
        const dx: number = endX - startX;
        const dy: number = endY - startY;
        const distance: number = Math.sqrt(dx * dx + dy * dy);
        const bow: number = Math.max(rules.SlurCrossStaffMinBow * bowScale,
                                     Math.min(rules.SlurCrossStaffMaxBow * bowScale, distance * rules.SlurCrossStaffBowFactor));
        const bowSign: number = this.placement === PlacementEnum.Above ? -1 : 1; // -1 = upwards (smaller y)

        this.bezierStartPt = new PointF2D(startX, startY);
        this.bezierStartControlPt = new PointF2D(startX + dx * 0.25, startY + dy * 0.25 + bowSign * bow);
        this.bezierEndControlPt = new PointF2D(startX + dx * 0.75, startY + dy * 0.75 + bowSign * bow);
        this.bezierEndPt = new PointF2D(endX, endY);
        return true;
    }

    /**
     * Sums the relative positions from box up to (but not including) the given ancestor box, giving box's
     * position in the ancestor's coordinate system.
     */
    private positionRelativeToBox(box: BoundingBox, ancestor: BoundingBox): PointF2D {
        let x: number = 0;
        let y: number = 0;
        let current: BoundingBox = box;
        while (current && current !== ancestor) {
            x += current.RelativePosition.x;
            y += current.RelativePosition.y;
            current = current.Parent;
        }
        return new PointF2D(x, y);
    }

    /**
     * This method calculates the Start and End Positions of the Slur Curve.
     * @param slurStartNote
     * @param slurEndNote
     * @param staffLine
     * @param startX
     * @param startY
     * @param endX
     * @param endY
     * @param rules
     * @param skyBottomLineCalculator
     */
    /** The x of a grace note's voice entry in its staff line. Grace notes are drawn beside the main note of their staff entry, left
     *  of it or, after it, right of it (see VexFlowStaffEntry.positionGraceEntries()).
     */
    private graceVoiceEntryX(graceNote: GraphicalNote): number {
        const staffEntry: GraphicalStaffEntry = graceNote.parentVoiceEntry.parentStaffEntry;
        return staffEntry.parentMeasure.PositionAndShape.RelativePosition.x + staffEntry.PositionAndShape.RelativePosition.x +
            graceNote.parentVoiceEntry.PositionAndShape.RelativePosition.x;
    }

    private calculateStartAndEnd(   slurStartNote: GraphicalNote,
                                    slurEndNote: GraphicalNote,
                                    staffLine: StaffLine,
                                    rules: EngravingRules,
                                    skyBottomLineCalculator: SkyBottomLineCalculator): {startX: number, startY: number, endX: number, endY: number} {
        const staffScale: number = this.StaffScale;
        let startX: number = 0;
        let startY: number = 0;
        let endX: number = 0;
        let endY: number = 0;
        this.articulationCorners = [];
        this.articulationsOutside = [];
        this.labelsOutside = [];

        if (slurStartNote) {
            // must be relative to StaffLine
            startX = slurStartNote.PositionAndShape.RelativePosition.x + slurStartNote.parentVoiceEntry.parentStaffEntry.PositionAndShape.RelativePosition.x
                                            + slurStartNote.parentVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;

            // If Slur starts on a Gracenote
            if (this.graceStart) {
                startX += slurStartNote.parentVoiceEntry.parentStaffEntry.staffEntryParent.PositionAndShape.RelativePosition.x;
            }

            //const first: GraphicalNote = slurStartNote.parentVoiceEntry.notes[0];

            // Determine Start/End Point coordinates with the VoiceEntry of the Start/EndNote of the slur
            const slurStartVE: GraphicalVoiceEntry = slurStartNote.parentVoiceEntry;

            if (this.placement === PlacementEnum.Above) {
                startY = slurStartVE.PositionAndShape.RelativePosition.y + slurStartVE.PositionAndShape.BorderTop;
                if (this.rules.SlurPlacementUseSkyBottomLine) {
                    startY = Math.min(endY, slurStartVE.parentStaffEntry.getSkylineMin());
                }
            } else {
                startY = slurStartVE.PositionAndShape.RelativePosition.y + slurStartVE.PositionAndShape.BorderBottom;
                if (this.rules.SlurPlacementUseSkyBottomLine) {
                    startY = Math.max(endY, slurStartVE.parentStaffEntry.getBottomlineMax());
                }
            }
            startY = this.getYPastArticulations(slurStartNote, true, startX, startY);

            // If the stem points towards the starting point of the slur, shift the slur by a small amount to start (approximately) at the x-position
            // of the notehead. Note: an exact calculation using the position of the note is too complicate for the payoff
            if ( slurStartVE.parentVoiceEntry.StemDirection === StemDirectionType.Down && this.placement === PlacementEnum.Below ) {
                startX -= 0.5 * staffScale;
            }
            if (slurStartVE.parentVoiceEntry.StemDirection === StemDirectionType.Up && this.placement === PlacementEnum.Above) {
                startX += 0.5 * staffScale;
            }
            // if (first.NoteStem && first.NoteStem.Direction === StemEnum.StemUp && this.placement === PlacementEnum.Above) {
            //     startX += first.NoteStem.PositionAndShape.RelativePosition.x;
            //     startY = skyBottomLineCalculator.getSkyLineMinAtPoint(staffLine, startX);
            // } else {
            //     const last: GraphicalNote = <GraphicalNote>slurStartNote[slurEndNote.parentVoiceEntry.notes.length - 1];
            //     if (last.NoteStem && last.NoteStem.Direction === StemEnum.StemDown && this.placement === PlacementEnum.Below) {
            //         startX += last.NoteStem.PositionAndShape.RelativePosition.x;
            //         startY = skyBottomLineCalculator.getBottomLineMaxAtPoint(staffLine, startX);
            //     } else {
            //     }
            // }
        } else {
            startX = 0;
        }

        if (slurEndNote) {
            endX = slurEndNote.PositionAndShape.RelativePosition.x + slurEndNote.parentVoiceEntry.parentStaffEntry.PositionAndShape.RelativePosition.x
                + slurEndNote.parentVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;

            // a grace note is drawn beside its staff entry's main note: its voice entry has its own position (unlike a main note's)
            if (this.graceEnd) {
                endX += slurEndNote.parentVoiceEntry.PositionAndShape.RelativePosition.x;
            }

            const slurEndVE: GraphicalVoiceEntry = slurEndNote.parentVoiceEntry;
            if (this.placement === PlacementEnum.Above) {
                endY = slurEndVE.PositionAndShape.RelativePosition.y + slurEndVE.PositionAndShape.BorderTop;
                if (this.rules.SlurPlacementUseSkyBottomLine) {
                    endY = Math.min(endY, slurEndVE.parentStaffEntry.getSkylineMin());
                }
            } else {
                endY = slurEndVE.PositionAndShape.RelativePosition.y + slurEndVE.PositionAndShape.BorderBottom;
                if (this.rules.SlurPlacementUseSkyBottomLine) {
                    endY = Math.max(endY, slurEndVE.parentStaffEntry.getBottomlineMax());
                }
            }
            endY = this.getYPastArticulations(slurEndNote, false, endX, endY);

            // If the stem points towards the endpoint of the slur, shift the slur by a small amount to start (approximately) at the x-position
            // of the notehead. Note: an exact calculation using the position of the note is too complicate for the payoff
            if ( slurEndVE.parentVoiceEntry.StemDirection === StemDirectionType.Down && this.placement === PlacementEnum.Below ) {
                endX -= 0.5 * staffScale;
            }
            if (slurEndVE.parentVoiceEntry.StemDirection === StemDirectionType.Up && this.placement === PlacementEnum.Above) {
                endX += 0.5 * staffScale;
            }
            // const first: GraphicalNote = <GraphicalNote>slurEndNote.parentVoiceEntry.notes[0];
            // if (first.NoteStem && first.NoteStem.Direction === StemEnum.StemUp && this.placement === PlacementEnum.Above) {
            //     endX += first.NoteStem.PositionAndShape.RelativePosition.x;
            //     endY = skyBottomLineCalculator.getSkyLineMinAtPoint(staffLine, endX);
            // } else {
            //     const last: GraphicalNote = <GraphicalNote>slurEndNote.parentVoiceEntry.notes[slurEndNote.parentVoiceEntry.notes.length - 1];
            //     if (last.NoteStem && last.NoteStem.Direction === StemEnum.StemDown && this.placement === PlacementEnum.Below) {
            //         endX += last.NoteStem.PositionAndShape.RelativePosition.x;
            //         endY = skyBottomLineCalculator.getBottomLineMaxAtPoint(staffLine, endX);
            //     } else {
            //         if (this.placement === PlacementEnum.Above) {
            //             const highestNote: GraphicalNote = last;
            //             endY = highestNote.PositionAndShape.RelativePosition.y;
            //             if (highestNote.NoteHead) {
            //                 endY += highestNote.NoteHead.PositionAndShape.BorderMarginTop;
            //             } else { endY += highestNote.PositionAndShape.BorderTop; }
            //         } else {
            //             const lowestNote: GraphicalNote = first;
            //             endY = lowestNote.parentVoiceEntry
            //             lowestNote.PositionAndShape.RelativePosition.y;
            //             if (lowestNote.NoteHead) {
            //                 endY += lowestNote.NoteHead.PositionAndShape.BorderMarginBottom;
            //             } else { endY += lowestNote.PositionAndShape.BorderBottom; }
            //         }
            //     }
            // }
        } else if (!this.slur.EndNote) {
            endX = this.getUnattachedEndX();
        } else {
            endX = staffLine.PositionAndShape.Size.width;
        }

        // if GraphicalSlur breaks over System, then the end/start of the curve is at the corresponding height with the known start/end
        if (!slurStartNote && !slurEndNote) {
            startY = -1.5 * staffScale;
            endY = -1.5 * staffScale;
        }
        if (!slurStartNote) {
            if (this.placement === PlacementEnum.Above) {
                startY = endY - staffScale;
            } else {
                startY = endY + staffScale;
            }
        }
        if (!slurEndNote) {
            if (!this.slur.EndNote) {
                endY = startY; // a short slur to the barline, like Sibelius draws one without end note (see Slur.HasUnattachedEnd)
            } else if (this.placement === PlacementEnum.Above) {
                endY = startY - staffScale;
            } else {
                endY = startY + staffScale;
            }
        }

        // if two slurs start/end at the same GraphicalNote, then the second gets an offset
        if (this.slur.startNoteHasMoreStartingSlurs() && this.slur.isSlurLonger()) {
            if (this.placement === PlacementEnum.Above) {
                startY -= rules.SlursStartingAtSameStaffEntryYOffset * staffScale;
            } else { startY += rules.SlursStartingAtSameStaffEntryYOffset * staffScale; }
        }
        if (this.slur.endNoteHasMoreEndingSlurs() && this.slur.isSlurLonger()) {
            if (this.placement === PlacementEnum.Above) {
                endY -= rules.SlursStartingAtSameStaffEntryYOffset * staffScale;
            } else { endY += rules.SlursStartingAtSameStaffEntryYOffset * staffScale; }
        }

        if (this.placement === PlacementEnum.Above) {
            startY = Math.min(startY, 1.5 * staffScale);
            endY = Math.min(endY, 1.5 * staffScale);
        } else {
            startY = Math.max(startY, staffLine.StaffHeight - 1.5 * staffScale);
            endY = Math.max(endY, staffLine.StaffHeight - 1.5 * staffScale);
        }

        return {startX, startY, endX, endY};
    }

    /**
     * The y that the slur keeps its distance (SlurNoteHeadYOffset) from at its start or end note: beyond the note's articulations
     * on the slur's side that go between the note and the slur. Only staccato dots and wedges and tenuto lines do (Behind Bars
     * p. 121): another mark, e.g. an accent or a fermata, and the ones beyond it go outside the slur, which stays closer to the
     * note (p. 122), and placeArticulationsOutside() moves them beyond it, with the fingerings stacked on them. Unless that takes
     * them too far from the note: then the slur goes past them too (see retryPastArticulationsOutside()).
     * So does an ornament, e.g. a trill or a mordent, which wasn't taken into account: the slur started at the note under it and
     * could run through it (isc's comment on PR #1830: Bach, Invention No. 1, m. 14, rising steeply to the next notes; Mozart,
     * Sonata K. 545, m. 15 and 17, under the trill). The marks under it stay inside, see below.
     * The marks are taken where Vexflow draws them, e.g. the staccato of a note on a line in the next stave space.
     * The corners of the marks the slur clears go to articulationCorners, for clearObstacles() to keep the curve that far from them
     * over their width too: e.g. the end of a slur above a stem-up note is at the stem, right of a staccato at the stem end, and a
     * short slur rising to it ran over the dot lower than its end.
     * @param note the slur's start or end note
     * @param isStart whether it is the start note
     * @param headX the x of the center of the note head, relative to the staff line
     * @param y the border of the note's voice entry on the slur's side, relative to the staff line
     * @returns y, or the outer edge of the outermost of the marks inside the slur
     */
    private getYPastArticulations(note: GraphicalNote, isStart: boolean, headX: number, y: number): number {
        const vfnote: any = (note as VexFlowGraphicalNote).vfnote?.[0];
        const stave: any = vfnote?.getStave?.();
        if (!stave) {
            return y;
        }
        const above: boolean = this.placement === PlacementEnum.Above;
        const outward: number = above ? -1 : 1;
        const position: number = above ? VF.Modifier.Position.ABOVE : VF.Modifier.Position.BELOW;
        const staveTopY: number = stave.getYForLine(0); // relative to the staff line, like the notes (see VexFlowMeasure.correctNotePositions())
        const marks: ArticulationOutside[] = vfnote.getModifiers()
            // (a breath mark is after the note)
            .filter((modifier: any) => (modifier.getCategory() === VF.Articulation.CATEGORY && modifier.type !== "abr" ||
                modifier.getCategory() === VF.Ornament.CATEGORY) && modifier.getPosition() === position)
            .map((articulation: any): ArticulationOutside => {
                const measure: () => ArticulationExtent = () => {
                    const extent: {left: number, right: number, top: number, bottom: number} = articulation.getExtent();
                    const [top, bottom] = [(extent.top - staveTopY) / unitInPixels, (extent.bottom - staveTopY) / unitInPixels];
                    return {
                        left: headX + extent.left / unitInPixels,
                        right: headX + extent.right / unitInPixels,
                        near: above ? -bottom : top, // as distances outward, see getOutwardExtent()
                        far: above ? -top : bottom,
                        inside: GraphicalSlur.articulationsInsideSlur.includes(articulation.type),
                    };
                };
                return {...measure(), isStart, articulation, measure};
            });
        marks.sort((a: ArticulationExtent, b: ArticulationExtent): number => a.near - b.near); // from the note outward
        // a fermata goes outside even when the other marks don't (Behind Bars pp. 188-189, see retryPastArticulationsOutside()), but
        //   none of a grace note's do, which VexFlowMusicSheetCalculator.calculateMeasureXLayout() doesn't reset for each render,
        //   nor the articulations under an ornament, which Vexflow stacks on them and doesn't move along (see Ornament.format())
        const clearEvery: boolean = isStart ? this.clearingEveryArticulationAt?.start : this.clearingEveryArticulationAt?.end;
        const ornamentIndex: number = marks.findIndex((mark: ArticulationOutside) => mark.articulation.getCategory() === VF.Ornament.CATEGORY);
        let distance: number = y * outward; // how far out the start or end is
        for (const [index, mark] of marks.entries()) {
            const keepInside: boolean = note.sourceNote.IsGraceNote || index < ornamentIndex;
            if (!mark.inside && !keepInside && (!clearEvery || GraphicalSlur.isFermata(mark))) {
                const outside: ArticulationOutside[] = marks.slice(index);
                this.articulationsOutside.push(...outside);
                this.addLabelsOutside(note, isStart, outside);
                break;
            }
            distance = Math.max(distance, mark.far);
            this.articulationCorners.push(new PointF2D(mark.left, mark.far * outward), new PointF2D(mark.right, mark.far * outward));
        }
        return distance * outward;
    }

    /**
     * Adds the labels stacked on the articulations left outside the slur at its start or end note to labelsOutside, to move along
     * with them: over them and beyond them, the fingerings of the note's staff entry (MusicSheetCalculator.calculateFingerings()
     * places them after the articulations) and, above the first staffline of the system, a measure number
     * (MusicSheetCalculator.calculateMeasureNumberPlacement(), before the fingerings).
     * @param outside the articulations left outside the slur, from the note outward
     */
    private addLabelsOutside(note: GraphicalNote, isStart: boolean, outside: ArticulationOutside[]): void {
        const staffLine: StaffLine = note.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine;
        const labels: LabelOutside[] = (note.parentVoiceEntry.parentStaffEntry.FingeringEntries ?? []).map((fingering: GraphicalLabel) => {
            const box: BoundingBox = fingering.PositionAndShape; // relative to the staffline
            return {box, isStart, left: box.RelativePosition.x + box.BorderLeft, right: box.RelativePosition.x + box.BorderRight,
                    isFingering: true};
        });
        const system: MusicSystem = staffLine?.ParentMusicSystem;
        if (this.placement === PlacementEnum.Above && staffLine === system?.StaffLines[0]) {
            for (const measureNumber of system.MeasureNumberLabels) {
                const box: BoundingBox = measureNumber.PositionAndShape;
                const x: number = box.RelativePosition.x - staffLine.PositionAndShape.RelativePosition.x;
                labels.push({box, isStart, left: x + box.BorderLeft, right: x + box.BorderRight, isFingering: false});
            }
        }
        const left: number = Math.min(...outside.map((mark: ArticulationOutside) => mark.left));
        const right: number = Math.max(...outside.map((mark: ArticulationOutside) => mark.right));
        for (const label of labels) {
            if (label.right > left && label.left < right && this.getOutwardExtent(label.box)[0] >= outside[0].near) {
                this.labelsOutside.push(label);
            }
        }
    }

    /** Whether the articulation is a fermata, which goes outside a slur at its start or end also when the other marks don't
     *  (see getYPastArticulations()). */
    private static isFermata(mark: ArticulationOutside): boolean {
        return mark.articulation.type.startsWith("a@"); // above or below
    }

    /**
     * Keeps the articulations left outside the slur at its start or end (see getYPastArticulations()) that the curve passes
     * beyond inside it after all, as they are not in its way: e.g. a slur below a note high above the staff starts below the
     * staff (calculateStartAndEnd()), and an accent under the note is between them. From the note outward, up to the first one
     * the curve runs into or passes under. The labels stacked on them then don't move either (see placeArticulationsOutside()).
     * @returns For the start and the end, whether the curve passes one of those closer than SlurNoteHeadYOffset, the distance it
     *          keeps from the marks inside it, less a little (see retryPastArticulationsOutside()).
     */
    private keepPassedArticulationsInside(): {start: boolean, end: boolean} {
        const staffScale: number = this.StaffScale;
        const passedClose: {start: boolean, end: boolean} = {start: false, end: false};
        for (const isStart of [true, false]) {
            const marks: ArticulationOutside[] = this.articulationsOutside.filter((mark: ArticulationOutside) => mark.isStart === isStart);
            let passed: number = 0;
            for (const mark of marks) {
                const beyond: number = this.getDistanceBeyond(mark.left, mark.right, mark.far);
                if (beyond < 0) {
                    break;
                }
                if (beyond < this.rules.SlurNoteHeadYOffset * staffScale - 0.1 * staffScale) {
                    passedClose[isStart ? "start" : "end"] = true;
                }
                passed++;
            }
            if (passed === 0) {
                continue;
            }
            this.articulationsOutside = this.articulationsOutside.filter((mark: ArticulationOutside) => !marks.slice(0, passed).includes(mark));
            if (passed === marks.length) {
                this.labelsOutside = this.labelsOutside.filter((label: LabelOutside) => label.isStart !== isStart);
            }
        }
        return passedClose;
    }

    /** How far the curve passes beyond a box from left to right (relative to the staffline) whose far edge is far out (see
     *  getOutwardExtent()), at the closest over its width: negative if it runs into it or passes under it, Infinity if it doesn't
     *  reach over it. */
    private getDistanceBeyond(left: number, right: number, far: number): number {
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        let beyond: number = Number.POSITIVE_INFINITY;
        for (let i: number = 0; i <= 200; i++) {
            // (calculateCurvePointAtIndex(1) is not the end point, but (0, 0))
            const point: PointF2D = i < 200 ? this.calculateCurvePointAtIndex(i / 200) : this.bezierEndPt;
            if (point.x >= left && point.x <= right) {
                beyond = Math.min(beyond, point.y * outward - far);
            }
        }
        return beyond;
    }

    /**
     * Calculates the curve again if placeArticulationsOutside() would move the articulations left outside the slur at its start
     * or end too far from their note, this time with the slur past every articulation of that note but a fermata: if the slur
     * leaves the note so steeply that it gets more than articulationOutsideSlurMaxRise further out over them than at its tip, e.g.
     * a short slur rising to a high note (Behind Bars p. 122: accents at the ends of a slur go inside it when they would otherwise
     * be too far from the note to be immediately apparent; a pause goes outside, pp. 188-189). Or if the curve passes too close
     * beyond one it keeps inside (see keepPassedArticulationsInside()). Before retryPastEndFingerings(), whose fingerings are then
     * those of the new curve.
     * @param passedClose For the start and the end, whether the curve passes too close beyond an articulation it keeps inside.
     * @returns Whether the curve was calculated again (and added to the sky or bottom line), so there is nothing left to do.
     */
    private retryPastArticulationsOutside(rules: EngravingRules, passedClose: {start: boolean, end: boolean}): boolean {
        if (this.clearingEveryArticulationAt || this.fingeringsRunInto) {
            return false; // this is a later calculation
        }
        const staffScale: number = this.StaffScale;
        const tooFar: (isStart: boolean) => boolean = (isStart: boolean) =>
            this.getShiftOutside(isStart) > 0 && this.getRiseOutside(isStart) > GraphicalSlur.articulationOutsideSlurMaxRise * staffScale;
        const retry: {start: boolean, end: boolean} = {start: passedClose.start || tooFar(true), end: passedClose.end || tooFar(false)};
        if (!retry.start && !retry.end) {
            return false;
        }
        this.clearingEveryArticulationAt = retry;
        try {
            this.calculateCurve(rules);
        } finally {
            this.clearingEveryArticulationAt = undefined;
        }
        return true;
    }

    /**
     * Moves the articulations of the start and end notes that getYPastArticulations() left outside the slur beyond it, where it
     * would run into them or pass closer to them than articulationOutsideSlurDistance, with the labels stacked on them, and adds
     * them to the sky or bottom line. Behind Bars p. 122: accents at the beginning and end of a slur go outside it, so that the
     * slur can remain closer to the note heads; pp. 188-189: so does a pause. Each mark stays at least as far from the one under
     * it as Vexflow put it.
     * The marks move by their y_shift, which VexFlowMusicSheetCalculator.calculateMeasureXLayout() resets for every render.
     * A measure number is added to the sky line after the slurs (MusicSheetCalculator.calculateMeasureNumberSkyline()).
     */
    private placeArticulationsOutside(staffLine: StaffLine): void {
        const staffScale: number = this.StaffScale;
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        for (const isStart of [true, false]) {
            const shift: number = this.getShiftOutside(isStart);
            if (shift <= 0) {
                continue;
            }
            let moved: number = 0; // the most a mark moved
            let under: {far: number, newFar: number}; // the far edge of the mark under the next one, before and after moving it
            for (const mark of this.articulationsOutside.filter((outside: ArticulationOutside) => outside.isStart === isStart)) {
                const near: number = under ? Math.max(mark.near + shift, under.newFar + mark.near - under.far) : mark.near + shift;
                let extent: ArticulationExtent = mark.measure();
                // Vexflow snaps it to a half stave space, never back, but up to half a space out: a smaller shift can leave it where it
                //   is, e.g. 0.15 for an accent just above the staff
                for (let i: number = 0; i < 8 && extent.near < near - 0.001; i++) {
                    const step: number = Math.max(near - extent.near, 0.1 * staffScale);
                    mark.articulation.setYShift((mark.articulation.y_shift ?? 0) + step * outward * unitInPixels);
                    extent = mark.measure();
                }
                moved = Math.max(moved, extent.near - mark.near);
                under = {far: mark.far, newFar: extent.far};
                this.addToSkyBottomLine(staffLine, extent.left, extent.right, extent.far);
            }
            for (const label of this.labelsOutside.filter((outside: LabelOutside) => outside.isStart === isStart)) {
                label.box.RelativePosition.y += moved * outward;
                if (label.isFingering) {
                    this.addToSkyBottomLine(staffLine, label.left, label.right, this.getOutwardExtent(label.box)[1]);
                }
            }
        }
    }

    /** How far the articulations left outside the slur at its start or end (see getYPastArticulations()), and the labels stacked
     *  on them, have to move out to keep articulationOutsideSlurDistance from the slur as drawn, over their width (0 if they do). */
    private getShiftOutside(isStart: boolean): number {
        const staffScale: number = this.StaffScale;
        const boxes: {left: number, right: number, near: number}[] =
            this.articulationsOutside.filter((mark: ArticulationOutside) => mark.isStart === isStart);
        for (const label of this.labelsOutside.filter((outside: LabelOutside) => outside.isStart === isStart)) {
            boxes.push({left: label.left, right: label.right, near: this.getOutwardExtent(label.box)[0]});
        }
        let shift: number = 0;
        if (boxes.length > 0) {
            for (const point of this.getOuterEdge()) {
                for (const box of boxes) {
                    if (point.x >= box.left && point.x <= box.right) {
                        shift = Math.max(shift, point.distance + GraphicalSlur.articulationOutsideSlurDistance * staffScale - box.near);
                    }
                }
            }
        }
        return shift;
    }

    /** How much further out the slur's outer edge gets over the articulations left outside it at its start or end, but fermatas,
     *  than at its tip (0 if there are none): see retryPastArticulationsOutside(). */
    private getRiseOutside(isStart: boolean): number {
        const marks: ArticulationOutside[] = this.articulationsOutside.filter((mark: ArticulationOutside) =>
            mark.isStart === isStart && !GraphicalSlur.isFermata(mark));
        const edge: {x: number, distance: number}[] = this.getOuterEdge();
        const tip: {x: number, distance: number} = isStart ? edge[0] : edge[edge.length - 1];
        let rise: number = 0;
        for (const point of edge) {
            if (marks.some((mark: ArticulationOutside) => point.x >= mark.left && point.x <= mark.right)) {
                rise = Math.max(rise, point.distance - tip.distance);
            }
        }
        return rise;
    }

    /** Points along the outer edge of the slur as VexFlowMusicSheetDrawer.drawSlur() draws it, the curve with its ends 0.05 and its
     *  control points 0.3 further out: their x, relative to the staffline, and how far out they are (see getOutwardExtent()). */
    private getOuterEdge(): {x: number, distance: number}[] {
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        const [p0, p1, p2, p3] = [this.bezierStartPt, this.bezierStartControlPt, this.bezierEndControlPt, this.bezierEndPt];
        const points: {x: number, distance: number}[] = [];
        for (let i: number = 0; i <= 200; i++) {
            const t: number = i / 200;
            const [b0, b1, b2, b3] = [(1 - t) * (1 - t) * (1 - t), 3 * (1 - t) * (1 - t) * t, 3 * (1 - t) * t * t, t * t * t];
            points.push({
                x: b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
                distance: (b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y) * outward + 0.05 * (b0 + b3) + 0.3 * (b1 + b2),
            });
        }
        return points;
    }

    /** Adds a box from left to right (relative to the staffline) whose far edge is far out (see getOutwardExtent()) to the sky or
     *  bottom line, like calculateCurve() the curve. */
    private addToSkyBottomLine(staffLine: StaffLine, left: number, right: number, far: number): void {
        const above: boolean = this.placement === PlacementEnum.Above;
        const line: number[] = above ? staffLine.SkyLine : staffLine.BottomLine;
        const samplingUnit: number = staffLine.SkyBottomLineCalculator.SamplingUnit;
        for (let i: number = Math.max(0, Math.floor(left * samplingUnit)); i < Math.min(line.length, Math.ceil(right * samplingUnit)); i++) {
            line[i] = above ? Math.min(line[i], -far) : Math.max(line[i], far);
        }
    }

    /** Vexflow's types of the articulations that go inside a slur also at its start and end note (see getYPastArticulations()):
     *  staccato, staccatissimo (wedge), tenuto. */
    private static readonly articulationsInsideSlur: string[] = ["a.", "av", "a-"];
    /** How far an articulation outside a slur at its start or end stays from it (see placeArticulationsOutside()). */
    private static readonly articulationOutsideSlurDistance: number = 0.3;
    /** How much further out than at its tip a slur may get over the articulations outside it at its start or end: if it leaves the
     *  note more steeply, they go inside it (see retryPastArticulationsOutside()). Over an accent, a slur leaving the note gently
     *  rises up to about 0.45. */
    private static readonly articulationOutsideSlurMaxRise: number = 0.6;
    /** How many times a slur's end goes further out past the accidentals of its end note at most (see retryPastEndAccidentals()). */
    private static readonly endPastAccidentalsMaxTries: number = 3;
    /** The most steps softenControlPoints() takes before it moves straight to the band's near edge. */
    private static readonly maxSofteningSteps: number = 10000;

    /** Where a slur without end note ends (see Slur.HasUnattachedEnd), relative to the staffline: at the barline of its
     *  measure, before the end instructions like a repeat sign or a clef change at the measure end.
     *  If that's too close to the start note to look like a slur (e.g. before a repeat sign), it reaches a bit past the note,
     *  over the repeat dots, but not up to the barline.
     */
    private getUnattachedEndX(): number {
        const staffScale: number = this.StaffScale;
        const endMeasure: GraphicalMeasure = this.staffEntries[this.staffEntries.length - 1].parentMeasure;
        const measureEndX: number = endMeasure.PositionAndShape.RelativePosition.x + endMeasure.PositionAndShape.Size.width;
        const startStaffEntry: GraphicalStaffEntry = this.staffEntries[0];
        const minEndX: number = startStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
            startStaffEntry.PositionAndShape.RelativePosition.x + startStaffEntry.PositionAndShape.BorderRight + 0.8 * staffScale;
        return Math.max(measureEndX - (endMeasure.endInstructionsWidth ?? 0), Math.min(minEndX, measureEndX - 0.5 * staffScale));
    }

    /**
     * This method calculates the placement of the Curve.
     * @param skyBottomLineCalculator
     * @param staffLine
     */
    private calculatePlacement(skyBottomLineCalculator: SkyBottomLineCalculator, staffLine: StaffLine): void {
        // old version: when lyrics are given place above:
        // if ( !this.slur.StartNote.ParentVoiceEntry.LyricsEntries.isEmpty || (this.slur.EndNote
        //                                     && !this.slur.EndNote.ParentVoiceEntry.LyricsEntries.isEmpty) ) {
        //     this.placement = PlacementEnum.Above;
        //     return;
        // }

        if (this.rules.SlurPlacementFromXML && this.slur.PlacementXml !== PlacementEnum.NotYetDefined) {
            this.placement = this.slur.PlacementXml;
            return;
        }

        // if any StaffEntry belongs to a Measure with multiple Voices, than
        // if Slur's Start- or End-Note belongs to a LinkedVoice Below else Above
        for (let idx: number = 0, len: number = this.staffEntries.length; idx < len; ++idx) {
            const graphicalStaffEntry: GraphicalStaffEntry = this.staffEntries[idx];
            if (graphicalStaffEntry.parentMeasure.hasMultipleVoices()) {
                if (this.slur.StartNote.ParentVoiceEntry.ParentVoice instanceof LinkedVoice ||
                    this.slur.EndNote?.ParentVoiceEntry.ParentVoice instanceof LinkedVoice) {
                    this.placement = PlacementEnum.Below;
                } else { this.placement = PlacementEnum.Above; }
                return;
            }
        }

        // when lyrics are given place above:
        for (let idx: number = 0, len: number = this.staffEntries.length; idx < len; ++idx) {
            const graphicalStaffEntry: GraphicalStaffEntry = this.staffEntries[idx];
            if (graphicalStaffEntry.LyricsEntries.length > 0) {
                this.placement = PlacementEnum.Above;
                return;
            }
        }
        const startStaffEntry: GraphicalStaffEntry = this.staffEntries[0];
        const endStaffEntry: GraphicalStaffEntry = this.staffEntries[this.staffEntries.length - 1];

        // single Voice, opposite to StemDirection
        // here should only be one voiceEntry, so we can take graphicalVoiceEntries[0]:
        const startStemDirection: StemDirectionType = startStaffEntry.graphicalVoiceEntries[0].parentVoiceEntry.StemDirection;
        // A slur that stops on a grace note (whose stem is up whatever its pitch, mostly) is placed by its start note, like MuseScore
        //   does: e.g. above from a note with its stem down. (The end staff entry's first voice entry would be its main note's or another
        //   grace note's.)
        const endStemDirection: StemDirectionType = this.graceEnd ? startStemDirection :
            endStaffEntry.graphicalVoiceEntries[0].parentVoiceEntry.StemDirection;
        if (startStemDirection  ===
            endStemDirection) {
            this.placement = (startStemDirection === StemDirectionType.Up) ? PlacementEnum.Below : PlacementEnum.Above;
            if (this.rules.SlurPlacementAtStems) {
                this.placement = (startStemDirection === StemDirectionType.Up) ? PlacementEnum.Above : PlacementEnum.Below;
            }
        } else {
            // Placement at the side with the minimum border
            let sX: number = startStaffEntry.PositionAndShape.BorderLeft + startStaffEntry.PositionAndShape.RelativePosition.x
                        + startStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;
            const eX: number = endStaffEntry.PositionAndShape.BorderRight + endStaffEntry.PositionAndShape.RelativePosition.x
                        + endStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;

            if (this.graceStart) {
                sX += endStaffEntry.PositionAndShape.RelativePosition.x;
            }

            // get SkyBottomLine borders
            const minAbove: number = skyBottomLineCalculator.getSkyLineMinInRange(sX, eX) * -1;
            const maxBelow: number = skyBottomLineCalculator.getBottomLineMaxInRange(sX, eX) - staffLine.StaffHeight;

            if (maxBelow > minAbove) {
                this.placement = PlacementEnum.Above;
            } else { this.placement = PlacementEnum.Below; }
        }
    }

    /**
     * Calculates the curve again if it runs into a fingering of its start or end note, with its start or end past those or beside them
     * (see placePastEndFingerings()), e.g. one right above the last note. calculateTopPoints() and calculateBottomPoints() leave
     * the start and end staff entries out: the tangents to something right above the start or end would be vertical.
     * Only the part of those staff entries the curve passes over counts, from the start or end to the entry's edge
     * towards the other end: not e.g. the fingering left of the stem a slur above a note with its stem up starts at.
     * @param startEntryX The edge of the start note's staff entry towards the end, relative to the staffline.
     * @param endEntryX The edge of the end note's staff entry towards the start.
     * @returns Whether the curve was calculated again (and added to the sky or bottom line), so there is nothing left to do.
     */
    private retryPastEndFingerings(rules: EngravingRules, startNote: GraphicalNote, endNote: GraphicalNote,
                                   startEntryX: number, endEntryX: number): boolean {
        if (this.fingeringsRunInto) {
            return false; // this is a later calculation, past or beside them
        }
        const start: BoundingBox[] = this.getFingeringsRunInto(startNote, this.bezierStartPt.x, startEntryX);
        const end: BoundingBox[] = this.getFingeringsRunInto(endNote, endEntryX, this.bezierEndPt.x);
        if (start.length === 0 && end.length === 0) {
            return false;
        }
        this.fingeringsRunInto = {start, end, furthestOut: this.getFurthestOut()};
        try {
            this.calculateCurve(rules);
        } finally {
            this.fingeringsRunInto = undefined;
        }
        return true;
    }

    /**
     * Calculates the curve again with its start and end past the fingerings of their notes if it starts or ends beside them
     * (see placePastEndFingerings()), low, and then runs into what the sky or bottom line holds where the curve isn't kept clear of
     * it (see getDepthIntoEnds()): e.g. the sharp of its end note, left of the fingering it ends beside, or the flat of the next
     * note, which it ran through from beside the fingering of its start note, or, for a slur from the previous staffline, the key
     * signature. Past the fingerings, the curve stays further out, as before PR #1830 (isc's comment on PR #1830: Chopin, Ballade
     * No. 1, m. 83, m. 108 and m. 111, Nocturne op. 9 no. 2, m. 27). Unless it runs in about as deep from there: then it was something
     * else, e.g. a slur ending above the start note, and the curve goes beside them again.
     * @param beside Whether the curve starts or ends beside the fingerings.
     * @param startEntryX The x where the sky or bottom line points of calculateTopPoints() or calculateBottomPoints() start.
     * @param endEntryX The x where they end.
     * @returns Whether the curve was calculated again (and added to the sky or bottom line), so there is nothing left to do.
     */
    private retryPastBesideFingerings(rules: EngravingRules, staffLine: StaffLine, beside: boolean, startEntryX: number,
                                      endEntryX: number): boolean {
        const fingerings: FingeringsRunInto = this.fingeringsRunInto;
        const tryingPast: boolean = fingerings?.notBeside === undefined; // beside them, not tried past them yet
        if (!fingerings || fingerings.notBeside === false || tryingPast && !beside) {
            return false; // the first calculation, nothing beside them, or beside them after all
        }
        const depth: number = this.getDepthIntoEnds(staffLine, startEntryX, endEntryX);
        if (tryingPast ? depth <= 0 : depth <= fingerings.besideDepth - 0.1 * this.StaffScale) {
            return false;
        }
        fingerings.besideDepth ??= depth;
        fingerings.notBeside = tryingPast;
        this.calculateCurve(rules);
        return true;
    }

    /**
     * Calculates the curve again with its end further out (up for a slur above) if it runs into the accidentals of the chord it
     * ends at (see getEndAccidentals()), or passes closer than half SlurNoteHeadYOffset to them: calculateTopPoints() and
     * calculateBottomPoints() stop at the left border of the end staff entry, left of the accidentals, so the curve ran into e.g.
     * the sharp of a high note it rises to steeply, or the flat of a note it comes down to (sschmidTU's review of PR #1832: Haydn,
     * Concertante, m. 161; Telemann, Sonata No. 1, Dolce, m. 13; Actor Prelude, m. 16; Schubert, An die Musik, m. 16).
     * Not by keeping the curve clear of them with the end at the note: right next to the end, that takes a tangent steeper than
     * SlurTangentMaxAngle (see clearObstacles()), or, steeper tangents counting them in, a high arch over the whole slur.
     * Moving the end out moves the curve near it about as far, so it goes out by how deep the curve ran in, and again if the
     * curve still does, a few times at most. But not further out than the accidentals' far edge plus half SlurNoteHeadYOffset,
     * half as far from them as from the note: rising steeply to its end, the curve is lower over the accidental than there, and
     * the end would float far from the note (Haydn, m. 161). From there, clearObstacles() keeps the curve that far from them,
     * like from the articulations at its start and end (see articulationCorners). A slur that keeps as much space from an
     * accidental as from a note ends far from its note, e.g. a slur below a note with a sharp (Schumann, The Wild Horseman,
     * m. 3), and arches more than needed.
     * @returns Whether the curve was calculated again (and added to the sky or bottom line), so there is nothing left to do.
     */
    private retryPastEndAccidentals(rules: EngravingRules, endNote: GraphicalNote): boolean {
        const staffScale: number = this.StaffScale;
        const past: EndPastAccidentals = this.endPastAccidentals;
        if (past?.clearing) {
            return false; // the last calculation, clear of them
        }
        const accidentals: AccidentalExtent[] = past?.accidentals ?? this.getEndAccidentals(endNote);
        const margin: number = this.rules.SlurNoteHeadYOffset * staffScale / 2;
        const depth: number = Math.max(0, ...accidentals.map(({left, right, far}: AccidentalExtent) => margin - this.getDistanceBeyond(left, right, far)));
        if (depth <= 0) {
            return false;
        }
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        // how much further out the end may go, to half as far beyond them as it is from the note
        const room: number = Math.max(...accidentals.map((accidental: AccidentalExtent) => accidental.far)) + margin - this.bezierEndPt.y * outward;
        const tries: number = (past?.tries ?? 0) + 1;
        const clearing: boolean = room <= 0.01 || tries > GraphicalSlur.endPastAccidentalsMaxTries;
        this.endPastAccidentals = {accidentals, shift: (past?.shift ?? 0) + (clearing ? 0 : Math.min(depth, room)), tries, clearing};
        try {
            this.calculateCurve(rules);
        } finally {
            this.endPastAccidentals = past;
        }
        return true;
    }

    /**
     * The accidentals of the chord the slur ends at: their left and right, relative to the staffline, and their far edges from the
     * staff on the slur's side, as distances outward (see getOutwardExtent()). Where Accidental.draw() renders them: the glyph's
     * right edge at the x of getModifierStartXY() plus the accidental's x shift, and a cautionary one's parentheses on either side.
     */
    private getEndAccidentals(endNote: GraphicalNote): AccidentalExtent[] {
        const vfnote: any = (endNote as VexFlowGraphicalNote)?.vfnote?.[0];
        const stave: any = vfnote?.getStave?.();
        const vfAccidentals: any[] = (stave && vfnote.preFormatted ? vfnote.getModifiers() : [])
            .filter((modifier: any) => modifier.getCategory() === VF.Accidental.CATEGORY);
        if (vfAccidentals.length === 0) {
            return [];
        }
        vfnote.setStave(stave); // a note's ys follow the stave only when its voice draws it, as in Articulation.getExtent()
        // the Vexflow note's x is relative to the measure (see VexFlowStaffEntry.positionNotesAtNoteHeads())
        const measureX: number = endNote.parentVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;
        const staveTopY: number = stave.getYForLine(0); // relative to the staff line, like the notes (see VexFlowMeasure.correctNotePositions())
        const above: boolean = this.placement === PlacementEnum.Above;
        const accidentals: AccidentalExtent[] = [];
        for (const accidental of vfAccidentals) {
            const {x, y} = vfnote.getModifierStartXY(accidental.getPosition(), accidental.getIndex());
            let glyphX: number = x + accidental.getXShift();
            const glyphs: {glyph: any, x: number}[] = [];
            if (accidental.cautionary) {
                const {parenLeft, parenRight, glyph, render_options: {parenLeftPadding, parenRightPadding}} = accidental;
                glyphs.push({glyph: parenRight, x: glyphX});
                glyphX -= parenRight.getMetrics().width + parenRightPadding + accidental.accidental.parenRightPaddingAdjustment;
                glyphs.push({glyph, x: glyphX});
                glyphX -= glyph.getMetrics().width + parenLeftPadding;
                glyphs.push({glyph: parenLeft, x: glyphX});
            } else {
                glyphs.push({glyph: accidental.glyph, x: glyphX});
            }
            for (const {glyph, x: renderX} of glyphs) {
                const left: number = (renderX + glyph.originShift.x + glyph.bbox.getX()) / unitInPixels + measureX;
                const top: number = (y + accidental.y_shift + glyph.originShift.y + glyph.bbox.getY() - staveTopY) / unitInPixels;
                const far: number = above ? -top : top + glyph.bbox.getH() / unitInPixels;
                accidentals.push({left, right: left + glyph.bbox.getW() / unitInPixels, far});
            }
        }
        return accidentals;
    }

    /**
     * How far the curve runs into what the sky or bottom line holds where it isn't kept clear of it (calculateTopPoints() and
     * calculateBottomPoints() leave it out), or passes closer than half SlurNoteHeadYOffset to it (0 if it doesn't): over the
     * start and end staff entries, between its start and startEntryX and between endEntryX and its end, and, for a slur from the
     * previous staffline, over the clef and the key signature it starts at (see calculateStartAndEnd()). Not over the fingerings
     * of those staff entries, nor the articulations left outside the slur, which move out of its way (see
     * placeArticulationsOutside()).
     * @param startEntryX The x where the sky or bottom line points of calculateTopPoints() or calculateBottomPoints() start.
     * @param endEntryX The x where they end.
     */
    private getDepthIntoEnds(staffLine: StaffLine, startEntryX: number, endEntryX: number): number {
        const above: boolean = this.placement === PlacementEnum.Above;
        const outward: number = above ? -1 : 1;
        const line: number[] = above ? staffLine.SkyLine : staffLine.BottomLine;
        const samplingUnit: number = staffLine.SkyBottomLineCalculator.SamplingUnit;
        // the edge of the staff on the slur's side, as a distance outward: nothing in the line beyond it there
        const staffEdge: number = above ? 0 : staffLine.StaffHeight;
        const margin: number = this.rules.SlurNoteHeadYOffset * this.StaffScale / 2;
        // the samples of the fingerings of the start and end staff entries, which the start or end can be beside, and of the
        //   articulations left outside the slur: they fill every sample they touch (see MusicSheetCalculator.calculateFingerings()),
        //   e.g. the one the start or end is in
        const skippedSamples: number[][] = [this.staffEntries[0], this.staffEntries[this.staffEntries.length - 1]]
            .flatMap((staffEntry: GraphicalStaffEntry) => staffEntry.FingeringEntries ?? [])
            .map(({PositionAndShape: box}: GraphicalLabel) => [box.RelativePosition.x + box.BorderLeft, box.RelativePosition.x + box.BorderRight])
            .concat(this.articulationsOutside.map((mark: ArticulationOutside) => [mark.left, mark.right]))
            .map(([left, right]: number[]) => [Math.floor(left * samplingUnit), Math.ceil(right * samplingUnit)]);
        let depth: number = 0;
        for (let i: number = 0; i <= 100; i++) {
            // (calculateCurvePointAtIndex(1) is not the end point, but (0, 0))
            const point: PointF2D = i < 100 ? this.calculateCurvePointAtIndex(i / 100) : this.bezierEndPt;
            const index: number = Math.floor(point.x * samplingUnit);
            if (point.x > startEntryX && point.x < endEntryX || index < 0 || index >= line.length ||
                skippedSamples.some(([first, end]: number[]) => index >= first && index < end)) {
                continue;
            }
            const value: number = line[index] * outward;
            if (value > staffEdge) {
                depth = Math.max(depth, value + margin - point.y * outward);
            }
        }
        return depth;
    }

    /** The fingerings of the note's staff entry that the curve passes closer than SlurNoteHeadYOffset to, or through, from fromX
     *  to toX (relative to the staffline). */
    private getFingeringsRunInto(note: GraphicalNote, fromX: number, toX: number): BoundingBox[] {
        const staffScale: number = this.StaffScale;
        const runInto: BoundingBox[] = [];
        for (const fingering of note?.parentVoiceEntry.parentStaffEntry.FingeringEntries ?? []) {
            const box: BoundingBox = fingering.PositionAndShape; // relative to the staffline, see calculateFingerings()
            if (this.isFingeringOutside(box)) {
                continue;
            }
            const [near, far] = this.getOutwardExtent(box);
            if (this.runsInto(box.RelativePosition.x + box.BorderLeft, box.RelativePosition.x + box.BorderRight, near, far, fromX, toX,
                              this.rules.SlurNoteHeadYOffset * staffScale)) {
                runInto.push(box);
            }
        }
        return runInto;
    }

    /** Whether the fingering is stacked on articulations left outside the slur, which it moves along with, beyond the slur (see
     *  placeArticulationsOutside()): the slur doesn't go past it. */
    private isFingeringOutside(box: BoundingBox): boolean {
        return this.labelsOutside.some((outside: LabelOutside) => outside.box === box);
    }

    /** Whether the curve passes closer than margin to, or through, a box from left to right whose outward extent (see
     *  getOutwardExtent()) is near to far, from fromX to toX (relative to the staffline). */
    private runsInto(left: number, right: number, near: number, far: number, fromX: number, toX: number, margin: number): boolean {
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        for (let i: number = 0; i <= 100; i++) {
            // (calculateCurvePointAtIndex(1) is not the end point, but (0, 0))
            const point: PointF2D = i < 100 ? this.calculateCurvePointAtIndex(i / 100) : this.bezierEndPt;
            if (point.x >= Math.max(fromX, left) && point.x <= Math.min(toX, right) &&
                point.y * outward > near - margin && point.y * outward < far + margin) {
                return true;
            }
        }
        return false;
    }

    /** How far out the curve gets (see getOutwardExtent()), at its furthest point. */
    private getFurthestOut(): number {
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        let furthest: number = Number.NEGATIVE_INFINITY;
        for (let i: number = 0; i <= 100; i++) {
            // (calculateCurvePointAtIndex(1) is not the end point, but (0, 0))
            const point: PointF2D = i < 100 ? this.calculateCurvePointAtIndex(i / 100) : this.bezierEndPt;
            furthest = Math.max(furthest, point.y * outward);
        }
        return furthest;
    }

    /** The near and far edges of the box from the staff on the slur's side, as distances outward (up for a slur above). */
    private getOutwardExtent(box: BoundingBox): number[] {
        const top: number = box.RelativePosition.y + box.BorderTop;
        const bottom: number = box.RelativePosition.y + box.BorderBottom;
        return this.placement === PlacementEnum.Above ? [-bottom, -top] : [top, bottom];
    }

    /**
     * Where the start or end goes if the curve ran into fingerings of its note (see retryPastEndFingerings()): past them
     * (clearEndFingerings()), or beside them, on the note head's side (on the stem's side, it starts at the stem's tip, where a beam
     * can be): left of their column at the end, right of it at the start. Beside them for a slur from a note to the next one that
     * would then climb by more than half its width, which keeps such a short slur close to its notes, below the fingerings, e.g. from
     * one chord of 16ths to the next. And for a slur whose start or end would be further out past them than the curve got without
     * them, unless it passes over fingerings of the notes between anyway: the slur would only fall from there, lopsided, e.g. from
     * the fingering on the staccato of the first of four chords with staccatos (isc's comment on PR #1828). Unless beside them, the
     * curve ran into what is at its ends (see retryPastBesideFingerings()).
     * @param x The start's or end's x.
     * @param y The start's or end's y.
     * @param entryX The edge of the note's staff entry towards the other end, relative to the staffline.
     * @param otherX The other end's x.
     * @param runInto The fingerings of the note's staff entry the curve ran into, see retryPastEndFingerings().
     * @param toNextNote Whether the slur goes from a note to the next one, both in this staffline.
     */
    private placePastEndFingerings(note: GraphicalNote, isStart: boolean, x: number, y: number, entryX: number, otherX: number,
                                   runInto: BoundingBox[], toNextNote: boolean): PointF2D {
        const staffScale: number = this.StaffScale;
        if (!runInto?.length) {
            return new PointF2D(x, y);
        }
        const pastY: number = isStart ? this.clearEndFingerings(note, x, entryX, y, runInto) :
            this.clearEndFingerings(note, entryX, x, y, runInto);
        const stem: StemDirectionType = note.parentVoiceEntry.parentVoiceEntry.StemDirection;
        const headSide: boolean = this.placement === PlacementEnum.Above ? stem !== StemDirectionType.Up : stem !== StemDirectionType.Down;
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        // the edge of the staff on the slur's side, as a distance outward
        const staffEdge: number = this.placement === PlacementEnum.Above ? 0 : note.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine.StaffHeight;
        const overMiddleFingerings: boolean = this.staffEntries.slice(1, -1).some((staffEntry: GraphicalStaffEntry) =>
            (staffEntry.FingeringEntries ?? []).some((fingering: GraphicalLabel) => this.getOutwardExtent(fingering.PositionAndShape)[1] > staffEdge));
        const lopsided: boolean = pastY * outward > this.fingeringsRunInto.furthestOut && !overMiddleFingerings;
        if (headSide && !this.fingeringsRunInto.notBeside && (toNextNote && Math.abs(pastY - y) > Math.abs(otherX - x) / 2 || lopsided)) {
            const gap: number = 0.3 * staffScale; // from the fingerings, a little less than the distance from the notes, as there is space in a text box
            const besideX: number = isStart ? Math.max(...runInto.map(box => box.RelativePosition.x + box.BorderRight)) + gap :
                Math.min(...runInto.map(box => box.RelativePosition.x + box.BorderLeft)) - gap;
            // not far from the note, and still a slur
            if (Math.abs(besideX - x) <= 1.2 * staffScale && (isStart ? otherX - besideX : besideX - otherX) >= 1.5 * staffScale) {
                return new PointF2D(besideX, y);
            }
        }
        return new PointF2D(x, pastY);
    }

    /**
     * Moves the start or the end of the slur away from the staff (up for a slur above, down for one below) past the given
     * fingerings of its note, which the curve ran into, and any stacked on them, keeping the distance from them it keeps from
     * its note (SlurNoteHeadYOffset).
     * @param note The slur's start or end note, if it is in this staffline.
     * @param fromX The left end of the part of the note's staff entry the curve passes over, relative to the staffline.
     * @param toX Its right end.
     * @param y The start's or end's y.
     * @param runInto The fingerings of the note's staff entry the curve ran into, see retryPastEndFingerings().
     * @returns The y of the start or end past the fingerings.
     */
    private clearEndFingerings(note: GraphicalNote, fromX: number, toX: number, y: number, runInto: BoundingBox[]): number {
        const staffScale: number = this.StaffScale;
        if (!runInto?.length) {
            return y;
        }
        const outward: number = this.placement === PlacementEnum.Above ? -1 : 1;
        const margin: number = this.rules.SlurNoteHeadYOffset * staffScale;
        // the fingerings over that part, nearest to the note first
        const boxes: BoundingBox[] = (note.parentVoiceEntry.parentStaffEntry.FingeringEntries ?? [])
            .map(fingering => fingering.PositionAndShape)
            .filter(box => box.RelativePosition.x + box.BorderRight > fromX && box.RelativePosition.x + box.BorderLeft < toX &&
                !this.isFingeringOutside(box))
            .sort((a, b) => this.getOutwardExtent(a)[0] - this.getOutwardExtent(b)[0]);
        let distance: number = y * outward; // how far out the start or end is
        for (const box of boxes) {
            const [near, far] = this.getOutwardExtent(box);
            if (runInto.includes(box) || near < distance + margin && far > distance - margin) {
                distance = Math.max(distance, far + margin);
            }
        }
        return distance * outward;
    }

    /** The points of the sky or bottom line for clearObstacles(): each sample at both its edges, since what it holds can be
     *  anywhere along it, e.g. the edge of a fingering under a slur rising steeply from its start. */
    private getObstacles(points: PointF2D[], skyBottomLineCalculator: SkyBottomLineCalculator): PointF2D[] {
        const halfSample: number = 0.5 / skyBottomLineCalculator.SamplingUnit;
        const obstacles: PointF2D[] = [];
        for (const point of points) {
            obstacles.push(new PointF2D(point.x - halfSample, point.y), new PointF2D(point.x + halfSample, point.y));
        }
        return obstacles;
    }

    /**
     * Raises the control points where the curve passes closer than SlurNoteHeadYOffset to an obstacle, e.g. the fingering of
     * the note next to the start. The tangents only keep the lines from the start and end through the control points above the
     * obstacles, and the curve runs below those lines, the more so near the start and end.
     * Coordinates as in calculateControlPoints(): the start at the origin, the end on the x-axis, the obstacles above it.
     * Raising a control point doesn't move the curve sideways: the curve's height at an x grows linearly with the control
     * points' heights. But it raises the whole curve, by much for an obstacle next to the start or end, where the control point
     * has only a small share in the curve. So if that would make the curve more than 0.5 higher, the tangents get steeper first
     * (steepenTangents()), which brings the curve up near its ends without raising its top.
     * Only the obstacles under the tangents count: the curve can reach them, running between them and its tangents.
     * The sky or bottom line doesn't say what is under its points: if the curve, raised, runs further into a fingering it passed
     * under or beside, it stays as it was (e.g. under a fingering on the stem of another voice, in the middle of a short slur).
     * The fingerings of the start and end notes are retryPastEndFingerings()'s.
     * @param endX The end point's x.
     * @param obstacles The sky- or bottom line points between the start and end staff entries.
     * @param fingerings The corners of the fingerings of the notes between the start and end, see getFingeringCorners().
     */
    private clearObstacles(startControlPoint: PointF2D, endControlPoint: PointF2D, endX: number, obstacles: PointF2D[],
                           fingerings: PointF2D[][]): void {
        const staffScale: number = this.StaffScale;
        const [startControlX, endControlX, startControlY, endControlY] = [startControlPoint.x, endControlPoint.x, startControlPoint.y,
                                                                          endControlPoint.y];
        const depths: number[] = fingerings.map(corners => this.getDepthIn(startControlPoint, endControlPoint, endX, corners));
        // the tangents' slopes: calculateAngles() puts them above the obstacles, except where it limits them to SlurTangentMaxAngle
        const startSlope: number = startControlPoint.y / startControlPoint.x;
        const endSlope: number = endControlPoint.y / (endX - endControlPoint.x);
        // out of the curve's reach, e.g. stems hanging over the slur from a beam above
        const reachable: PointF2D[] = obstacles.filter(obstacle => obstacle.x > 0 && obstacle.x < endX &&
            obstacle.y <= obstacle.x * startSlope && obstacle.y <= (endX - obstacle.x) * endSlope);
        let misses: {t: number, height: number, obstacle: PointF2D}[] = this.getMisses(startControlPoint, endControlPoint, endX, reachable);
        let raised: {startY: number, endY: number} = this.getRaisedControlPoints(startControlPoint, endControlPoint, endX, misses);
        const raise: number = this.getCurveTop(raised.startY, raised.endY).height -
            this.getCurveTop(startControlPoint.y, endControlPoint.y).height;
        if (raise > 0.5 * staffScale) {
            this.steepenTangents(startControlPoint, endControlPoint, endX, misses);
            misses = this.getMisses(startControlPoint, endControlPoint, endX, reachable);
            raised = this.getRaisedControlPoints(startControlPoint, endControlPoint, endX, misses);
        }
        startControlPoint.y = raised.startY;
        endControlPoint.y = raised.endY;
        // (give or take the sampling of getDepthIn())
        if (fingerings.some((corners, i) => this.getDepthIn(startControlPoint, endControlPoint, endX, corners) > depths[i] + 0.05 * staffScale)) {
            [startControlPoint.x, endControlPoint.x, startControlPoint.y, endControlPoint.y] = [startControlX, endControlX, startControlY,
                                                                                                endControlY];
        }
    }

    /**
     * The top corners of the measure numbers the curve ran into (see retryPastMeasureNumbers()), relative to the staffline, for
     * clearObstacles(), SlurNoteHeadYOffset further in: clearObstacles() keeps the curve that far from the corners, and it only
     * needs to pass over the number.
     */
    private getMeasureNumberCorners(staffLine: StaffLine): PointF2D[] {
        const staffScale: number = this.StaffScale;
        return (this.pastMeasureNumbers?.clearing ?? []).flatMap((box: BoundingBox) => {
            const x: number = box.RelativePosition.x - staffLine.PositionAndShape.RelativePosition.x; // (relative to the system)
            const top: number = box.RelativePosition.y + box.BorderTop + this.rules.SlurNoteHeadYOffset * staffScale;
            return [new PointF2D(x + box.BorderLeft, top), new PointF2D(x + box.BorderRight, top)];
        });
    }

    /**
     * Calculates the curve again over the measure numbers above the staffline (the system's first) it ran into, if any: e.g. a
     * long slur coming down to its end note right after the number of the end note's measure. The number stays above its
     * barline, where calculateMeasureNumberPlacement() placed it (before the slurs), and the slur goes over it, as close as it
     * fits: clearObstacles() raises the curve only where the number is, the more so steepening its tangents.
     * Only the numbers it ran into: the numbers are not in the sky line the slurs are shaped by (calculateMeasureNumberSkyline()
     * adds them after the slurs), so that a number doesn't reshape a slur that passes over or under it anyway, e.g. a slur
     * ending at a low note after the number, or one from the previous system starting just over the number above the clef.
     * Not the numbers it can't get over, rising to them from its start or end at the steepest tangent allowed (SlurTangentMaxAngle,
     * see getRaisedControlPoints()): e.g. a slur from the previous system starting at the height of the number above the clef,
     * or one ending at a note right after the number, low in the staff; only moving its start or end could clear them. Nor the
     * ones moved outward with the articulations left outside the slur (labelsOutside).
     * If the curve still runs into a number then (e.g. limited by SlurTangentMaxAngle near its end, or by a fingering it would run
     * into, see clearObstacles()), it is calculated again without it: as before, rather than reshaped for nothing.
     * Hardly costs any time (2026-11, Chrome): almost every call stops at the reach test, and in the test samples it calculates
     * at most 9 curves again per render (Haydn, Concertante: 271 curves), within the noise of the render time. But it might
     * not be the best solution (e.g. it can't clear a number at a slur's end note, which only moving the end could), and can
     * be removed for a better one, e.g. one that places the numbers and the slurs together. Another option for the numbers it
     * leaves is to move the slur's start or end point away from the number, like retryPastEndAccidentals() does for the end
     * note's accidentals. But that changes more than the overlap: e.g. a start further left and an end further right make a
     * longer slur, an aesthetic change some might not like. Going over the number only changes the arc where the number is.
     * @returns Whether the curve was calculated again (and added to the sky line), so there is nothing left to do.
     */
    private retryPastMeasureNumbers(rules: EngravingRules, staffLine: StaffLine): boolean {
        const system: MusicSystem = staffLine.ParentMusicSystem;
        if (this.placement !== PlacementEnum.Above || staffLine !== system?.StaffLines[0]) {
            return false;
        }
        const past: PastMeasureNumbers = this.pastMeasureNumbers ?? {clearing: [], givenUp: []};
        // (staffline-relative boxes, the box of a measure number is relative to the system in x)
        const getExtent: (box: BoundingBox) => {left: number, right: number, top: number, bottom: number} = box => {
            const x: number = box.RelativePosition.x - staffLine.PositionAndShape.RelativePosition.x;
            return {left: x + box.BorderLeft, right: x + box.BorderRight, top: box.RelativePosition.y + box.BorderTop,
                    bottom: box.RelativePosition.y + box.BorderBottom};
        };
        // the curve passes through the number, deeper than tolerance
        const runsInto: (box: BoundingBox, tolerance: number) => boolean = (box, tolerance) => {
            const {left, right, top, bottom} = getExtent(box);
            const curve: {top: number, bottom: number} = this.getYRangeBetween(left, right);
            return curve !== undefined && curve.top < bottom - tolerance && curve.bottom > top + tolerance;
        };
        let next: PastMeasureNumbers;
        // (give or take clearObstacles()' sampling of the sky line)
        const failed: BoundingBox[] = past.clearing.filter(box => runsInto(box, 0.1));
        if (failed.length > 0) {
            next = {clearing: past.clearing.filter(box => !failed.includes(box)), givenUp: past.givenUp.concat(failed)};
        } else {
            const maxSlope: number = Math.tan(rules.SlurTangentMaxAngle * GraphicalSlur.degreesToRadiansFactor);
            const runInto: BoundingBox[] = system.MeasureNumberLabels.map((measureNumber: GraphicalLabel) => measureNumber.PositionAndShape)
                .filter((box: BoundingBox) => {
                    if (past.clearing.includes(box) || past.givenUp.includes(box) || this.labelsOutside.some(label => label.box === box)) {
                        return false;
                    }
                    const {left, right, top} = getExtent(box);
                    // out of reach from the start or end, at the steepest tangent allowed (see getRaisedControlPoints())
                    if (this.bezierStartPt.y - top > (left - this.bezierStartPt.x) * maxSlope ||
                        this.bezierEndPt.y - top > (this.bezierEndPt.x - right) * maxSlope) {
                        return false;
                    }
                    return runsInto(box, 0);
                });
            if (runInto.length === 0) {
                return false;
            }
            next = {clearing: past.clearing.concat(runInto), givenUp: past.givenUp};
        }
        this.pastMeasureNumbers = next;
        try {
            this.calculateCurve(rules);
        } finally {
            this.pastMeasureNumbers = past.clearing.length + past.givenUp.length > 0 ? past : undefined;
        }
        return true;
    }

    /**
     * The highest and lowest y of the curve between left and right, relative to the staffline like the curve's points (sampled
     * every 1/1000 of the curve), or undefined where the curve doesn't pass between them.
     */
    public getYRangeBetween(left: number, right: number): {top: number, bottom: number} | undefined {
        let top: number = Number.POSITIVE_INFINITY;
        let bottom: number = Number.NEGATIVE_INFINITY;
        for (let i: number = 0; i <= 1000; i++) {
            // (calculateCurvePointAtIndex(1) is not the end point, but (0, 0))
            const point: PointF2D = i < 1000 ? this.calculateCurvePointAtIndex(i / 1000) : this.bezierEndPt;
            if (point.x >= left && point.x <= right) {
                top = Math.min(top, point.y);
                bottom = Math.max(bottom, point.y);
            }
        }
        return top <= bottom ? {top, bottom} : undefined;
    }

    /** The corners of the fingerings of the notes between the start and end, relative to the staffline (see calculateFingerings()). */
    private getFingeringCorners(): PointF2D[][] {
        const fingerings: PointF2D[][] = [];
        for (const staffEntry of this.staffEntries.slice(1, -1)) {
            for (const fingering of staffEntry.FingeringEntries ?? []) {
                const box: BoundingBox = fingering.PositionAndShape;
                const [left, right] = [box.RelativePosition.x + box.BorderLeft, box.RelativePosition.x + box.BorderRight];
                const [top, bottom] = [box.RelativePosition.y + box.BorderTop, box.RelativePosition.y + box.BorderBottom];
                fingerings.push([new PointF2D(left, top), new PointF2D(right, top), new PointF2D(left, bottom), new PointF2D(right, bottom)]);
            }
        }
        return fingerings;
    }

    /** How far the curve runs into the box with these corners, from its nearest edge (0 if it doesn't; coordinates as in clearObstacles()). */
    private getDepthIn(startControlPoint: PointF2D, endControlPoint: PointF2D, endX: number, corners: PointF2D[]): number {
        const xs: number[] = corners.map(corner => corner.x);
        const ys: number[] = corners.map(corner => corner.y);
        const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        let depth: number = 0;
        for (let i: number = 1; i < 100; i++) {
            const t: number = i / 100;
            const x: number = 3 * (1 - t) * (1 - t) * t * startControlPoint.x + 3 * (1 - t) * t * t * endControlPoint.x + t * t * t * endX;
            const y: number = 3 * (1 - t) * (1 - t) * t * startControlPoint.y + 3 * (1 - t) * t * t * endControlPoint.y;
            if (x > left && x < right) {
                depth = Math.max(depth, Math.min(y - low, high - y));
            }
        }
        return depth;
    }

    /** Where the curve passes closer than SlurNoteHeadYOffset to the obstacles, and by how much (coordinates as in clearObstacles()). */
    private getMisses(startControlPoint: PointF2D, endControlPoint: PointF2D, endX: number,
                      obstacles: PointF2D[]): {t: number, height: number, obstacle: PointF2D}[] {
        const staffScale: number = this.StaffScale;
        const misses: {t: number, height: number, obstacle: PointF2D}[] = [];
        for (const obstacle of obstacles) {
            // the curve's x grows with t, since 0 <= startControlPoint.x <= endControlPoint.x <= endX: bisect
            let tMin: number = 0;
            let tMax: number = 1;
            for (let i: number = 0; i < 30; i++) {
                const tMid: number = (tMin + tMax) / 2;
                const x: number = 3 * (1 - tMid) * (1 - tMid) * tMid * startControlPoint.x + 3 * (1 - tMid) * tMid * tMid * endControlPoint.x
                    + tMid * tMid * tMid * endX;
                if (x < obstacle.x) {
                    tMin = tMid;
                } else {
                    tMax = tMid;
                }
            }
            const t: number = (tMin + tMax) / 2;
            const curveY: number = 3 * (1 - t) * (1 - t) * t * startControlPoint.y + 3 * (1 - t) * t * t * endControlPoint.y;
            const miss: number = obstacle.y + this.rules.SlurNoteHeadYOffset * staffScale - curveY;
            if (miss > 0) {
                misses.push({t, height: miss, obstacle});
            }
        }
        return misses;
    }

    /**
     * The heights of the control points at which the curve clears the misses, as low as possible: a miss in the first half of
     * the curve raises the start control point, one in the second half the end one, by as much as the miss that needs the most,
     * after what the start control point already gave. Not past the steepest tangent allowed (calculateAngles()): what is right
     * next to an end is out of the curve's reach. Coordinates as in clearObstacles().
     */
    private getRaisedControlPoints(startControlPoint: PointF2D, endControlPoint: PointF2D, endX: number,
                                   misses: {t: number, height: number}[]): {startY: number, endY: number} {
        let startRaise: number = 0;
        for (const miss of misses) {
            if (miss.t <= 0.5) {
                startRaise = Math.max(startRaise, miss.height / (3 * (1 - miss.t) * (1 - miss.t) * miss.t));
            }
        }
        let endRaise: number = 0;
        for (const miss of misses) {
            if (miss.t > 0.5) {
                const remaining: number = miss.height - 3 * (1 - miss.t) * (1 - miss.t) * miss.t * startRaise;
                endRaise = Math.max(endRaise, remaining / (3 * (1 - miss.t) * miss.t * miss.t));
            }
        }
        const maxSlope: number = Math.tan(this.rules.SlurTangentMaxAngle * GraphicalSlur.degreesToRadiansFactor);
        return {
            startY: Math.max(startControlPoint.y, Math.min(startControlPoint.y + startRaise, startControlPoint.x * maxSlope)),
            endY: Math.max(endControlPoint.y, Math.min(endControlPoint.y + endRaise, (endX - endControlPoint.x) * maxSlope)),
        };
    }

    /**
     * Moves the start control point towards the start and the end one towards the end, as far as the curve needs to clear the
     * misses before and after its top, but to no steeper tangents than SlurTangentMaxAngle - 10, leaving room to raise them.
     * The curve's height at t only depends on the control points' heights, so the curve then reaches the height it needs sooner
     * after the start (or later before the end), without its top getting higher. Coordinates as in clearObstacles().
     */
    private steepenTangents(startControlPoint: PointF2D, endControlPoint: PointF2D, endX: number,
                            misses: {t: number, height: number, obstacle: PointF2D}[]): void {
        const staffScale: number = this.StaffScale;
        const b1: (t: number) => number = t => 3 * (1 - t) * (1 - t) * t; // the control points' weights in the curve
        const b2: (t: number) => number = t => 3 * (1 - t) * t * t;
        const heightAt: (t: number) => number = t => b1(t) * startControlPoint.y + b2(t) * endControlPoint.y;
        const top: {t: number, height: number} = this.getCurveTop(startControlPoint.y, endControlPoint.y);
        let startControlX: number = startControlPoint.x;
        let endControlX: number = endControlPoint.x;
        for (const miss of misses) {
            const height: number = miss.obstacle.y + this.rules.SlurNoteHeadYOffset * staffScale;
            if (height >= top.height) {
                continue; // only raising the curve clears it
            }
            // where the curve reaches that height on the obstacle's side of the top: the curve rises from t = from to t = to
            let from: number = miss.t <= top.t ? 0 : 1;
            let to: number = top.t;
            for (let i: number = 0; i < 30; i++) {
                const mid: number = (from + to) / 2;
                if (heightAt(mid) < height) {
                    from = mid;
                } else {
                    to = mid;
                }
            }
            const t: number = to;
            // there, the curve's x must not be past the obstacle's (before the top) or before it (after the top)
            if (miss.t <= top.t) {
                startControlX = Math.min(startControlX, (miss.obstacle.x - b2(t) * endControlPoint.x - t * t * t * endX) / b1(t));
            } else {
                endControlX = Math.max(endControlX, (miss.obstacle.x - b1(t) * startControlPoint.x - t * t * t * endX) / b2(t));
            }
        }
        const steepestSlope: number = Math.tan((this.rules.SlurTangentMaxAngle - 10) * GraphicalSlur.degreesToRadiansFactor);
        startControlPoint.x = Math.min(startControlPoint.x, Math.max(startControlX, startControlPoint.y / steepestSlope, 0));
        endControlPoint.x = Math.max(endControlPoint.x, Math.min(endControlX, endX - endControlPoint.y / steepestSlope, endX));
    }

    /** The highest point of the curve (its t and its height), with the control points at the heights startY and endY
     *  (coordinates as in clearObstacles()). */
    private getCurveTop(startY: number, endY: number): {t: number, height: number} {
        const top: {t: number, height: number} = {t: 0.5, height: 0};
        for (let i: number = 1; i < 100; i++) {
            const t: number = i / 100;
            const height: number = 3 * (1 - t) * (1 - t) * t * startY + 3 * (1 - t) * t * t * endY;
            if (height > top.height) {
                top.t = t;
                top.height = height;
            }
        }
        return top;
    }

    /**
     * This method calculates the Points between Start- and EndPoint (case above).
     * @param start
     * @param end
     * @param staffLine
     * @param skyBottomLineCalculator
     */
    private calculateTopPoints(start: PointF2D, end: PointF2D, staffLine: StaffLine, skyBottomLineCalculator: SkyBottomLineCalculator): PointF2D[] {
        const points: PointF2D[] = [];
        let startIndex: number = skyBottomLineCalculator.getRightIndexForPointX(start.x, staffLine.SkyLine.length);
        let endIndex: number = skyBottomLineCalculator.getLeftIndexForPointX(end.x, staffLine.SkyLine.length);

        if (startIndex < 0) {
            startIndex = 0;
        }
        if (endIndex >= staffLine.SkyLine.length) {
            endIndex = staffLine.SkyLine.length - 1;
        }

        for (let i: number = startIndex; i < endIndex; i++) {
            const skylineValue: number = staffLine.SkyLine[i];
            // ignore default value (= 0) which is upper border of staffline
            if (skylineValue !== 0) {
                const point: PointF2D = new PointF2D((0.5 + i) / skyBottomLineCalculator.SamplingUnit, skylineValue);
                points.push(point);
            }
        }

        return points;
    }

    /**
     * This method calculates the Points between Start- and EndPoint (case below).
     * @param start
     * @param end
     * @param staffLine
     * @param skyBottomLineCalculator
     */
    private calculateBottomPoints(start: PointF2D, end: PointF2D, staffLine: StaffLine, skyBottomLineCalculator: SkyBottomLineCalculator): PointF2D[] {
        const points: PointF2D[] = [];

        // get BottomLine indices
        let startIndex: number = skyBottomLineCalculator.getRightIndexForPointX(start.x, staffLine.BottomLine.length);
        let endIndex: number = skyBottomLineCalculator.getLeftIndexForPointX(end.x, staffLine.BottomLine.length);
        if (startIndex < 0) {
            startIndex = 0;
        }
        if (endIndex >= staffLine.BottomLine.length) {
            endIndex = staffLine.BottomLine.length - 1;
        }

        for (let i: number = startIndex; i < endIndex; i++) {
            const bottomLineValue: number = staffLine.BottomLine[i];

            // ignore default value (= 4) which is lower border of staffline
            if (bottomLineValue !== 0) {
                const point: PointF2D = new PointF2D((0.5 + i) / skyBottomLineCalculator.SamplingUnit, bottomLineValue);
                points.push(point);
            }
        }

        return points;
    }

    /**
     * This method calculates the maximum slope between StartPoint and BetweenPoints.
     * @param points
     * @param start
     * @param end
     */
    private calculateMaxLeftSlope(points: PointF2D[], start: PointF2D, end: PointF2D): number {
        let slope: number = -Number.MAX_VALUE;
        const x: number = start.x;
        const y: number = start.y;

        for (let i: number = 0; i < points.length; i++) {
            if (Math.abs(points[i].y - Number.MAX_VALUE) < 0.0001 || Math.abs(points[i].y - (-Number.MAX_VALUE)) < 0.0001) {
                continue;
            }
            const pointSlope: number = (points[i].y - y) / (points[i].x - x);
            if (!Number.isNaN(pointSlope)) { // NaN if a point coincides with the start point (0/0)
                slope = Math.max(slope, pointSlope);
            }
        }

        // in case all Points don't have a meaningful value or the slope between Start- and EndPoint is just bigger
        const startEndSlope: number = Math.abs(end.y - y) / (end.x - x);
        if (!Number.isNaN(startEndSlope)) { // NaN if start and end point coincide (0/0)
            slope = Math.max(slope, startEndSlope);
        }
        //limit to 80 degrees
        slope = Math.min(slope, 5.6713);

        return slope;
    }

    /**
     * This method calculates the maximum slope between EndPoint and BetweenPoints.
     * @param points
     * @param start
     * @param end
     */
    private calculateMaxRightSlope(points: PointF2D[], start: PointF2D, end: PointF2D): number {
        let slope: number = Number.MAX_VALUE;
        const x: number = end.x;
        const y: number = end.y;

        for (let i: number = 0; i < points.length; i++) {
            if (Math.abs(points[i].y - Number.MAX_VALUE) < 0.0001 || Math.abs(points[i].y - (-Number.MAX_VALUE)) < 0.0001) {
                continue;
            }
            const pointSlope: number = (y - points[i].y) / (x - points[i].x);
            if (!Number.isNaN(pointSlope)) { // NaN if a point coincides with the end point (0/0)
                slope = Math.min(slope, pointSlope);
            }
        }

        // in case no Point has a meaningful value or the slope between Start- and EndPoint is just smaller
        const startEndSlope: number = (y - start.y) / (x - start.x);
        if (!Number.isNaN(startEndSlope)) { // NaN if start and end point coincide (0/0)
            slope = Math.min(slope, startEndSlope);
        }
        //limit to 80 degrees
        slope = Math.max(slope, -5.6713);

        return slope;
    }

    /**
     * This method returns the maximum (meaningful) points.Y.
     * @param points
     */
    private getPointListMaxY(points: PointF2D[]): number {
        let max: number = -Number.MAX_VALUE;

        for (let idx: number = 0, len: number = points.length; idx < len; ++idx) {
            const point: PointF2D = points[idx];
            if (Math.abs(point.y - (-Number.MAX_VALUE)) < 0.0001 || Math.abs(point.y - Number.MAX_VALUE) < 0.0001) {
                continue;
            }
            max = Math.max(max, point.y);
        }

        return max;
    }

    /**
     * This method calculates the translated and rotated PointsList (case above).
     * @param points
     * @param startX
     * @param startY
     * @param rotationMatrix
     */
    private calculateTranslatedAndRotatedPointListAbove(points: PointF2D[], startX: number, startY: number, rotationMatrix: Matrix2D): PointF2D[] {
        const transformedPoints: PointF2D[] = [];
        for (let i: number = 0; i < points.length; i++) {
            if (Math.abs(points[i].y - Number.MAX_VALUE) < 0.0001 || Math.abs(points[i].y - (-Number.MAX_VALUE)) < 0.0001) {
                continue;
            }

            let point: PointF2D = new PointF2D(points[i].x - startX, -(points[i].y - startY));
            point = rotationMatrix.vectorMultiplication(point);
            transformedPoints.push(point);
        }

        return transformedPoints;
    }

    /**
     * This method calculates the translated and rotated PointsList (case below).
     * @param points
     * @param startX
     * @param startY
     * @param rotationMatrix
     */
    private calculateTranslatedAndRotatedPointListBelow(points: PointF2D[], startX: number, startY: number, rotationMatrix: Matrix2D): PointF2D[] {
        const transformedPoints: PointF2D[] = [];
        for (let i: number = 0; i < points.length; i++) {
            if (Math.abs(points[i].y - Number.MAX_VALUE) < 0.0001 || Math.abs(points[i].y - (-Number.MAX_VALUE)) < 0.0001) {
                continue;
            }
            let point: PointF2D = new PointF2D(points[i].x - startX, points[i].y - startY);
            point = rotationMatrix.vectorMultiplication(point);
            transformedPoints.push(point);
        }

        return transformedPoints;
    }

    /**
     * This method calculates the HeightWidthRatio between the MaxYpoint (from the points between StartPoint and EndPoint)
     * and the X-distance from StartPoint to EndPoint.
     * @param endX
     * @param points
     */
    private calculateHeightWidthRatio(endX: number, points: PointF2D[]): number {
        if (points.length === 0) {
            return 0;
        }

        // in case of negative points
        const max: number = Math.max(0, this.getPointListMaxY(points));

        return max / endX;
    }

    /**
     * This method calculates the 2 ControlPoints of the SlurCurve.
     * @param endX
     * @param startAngle
     * @param endAngle
     * @param points
     */
    private calculateControlPoints(endX: number, startAngle: number, endAngle: number,
                                   points: PointF2D[], heightWidthRatio: number,
                                   startY: number, endY: number
    ): { startControlPoint: PointF2D, endControlPoint: PointF2D } {
        const staffScale: number = this.StaffScale;
        let heightFactor: number = this.rules.SlurHeightFactor;
        let widthFlattenFactor: number = 1;
        const cutoffAngle: number = this.rules.SlurHeightFlattenLongSlursCutoffAngle;
        const cutoffWidth: number = this.rules.SlurHeightFlattenLongSlursCutoffWidth;
        // console.log("width: " + endX);
        if (startAngle > cutoffAngle && endX > cutoffWidth) { // steep and wide slurs
            // console.log("steep angle: " + startAngle);
            widthFlattenFactor += endX / 70 * this.rules.SlurHeightFlattenLongSlursFactorByWidth; // double flattening for width = 70, factorByWidth = 1
            widthFlattenFactor *= 1 + (startAngle / 30 * this.rules.SlurHeightFlattenLongSlursFactorByAngle); // flatten more for higher angles.
            // TODO use sin or cos instead of startAngle directly
            heightFactor /= widthFlattenFactor; // flatten long slurs more
        }
        // TODO also offer a widthFlattenFactor for smaller slurs?

        // debug:
        // const measureNumber: number = this.staffEntries[0].parentMeasure.MeasureNumber; // debug
        // if (measureNumber === 10) {
        //     console.log("endX: " + endX);
        //     console.log("widthFlattenFactor: " + widthFlattenFactor);
        //     console.log("heightFactor: " + heightFactor);
        //     console.log("startAngle: " + startAngle);
        //     console.log("heightWidthRatio: " + heightWidthRatio);
        // }

        // calculate HeightWidthRatio between the MaxYpoint (from the points between StartPoint and EndPoint)
        // and the X-distance from StartPoint to EndPoint
        // use this HeightWidthRatio to get a "normalized" Factor (based on tested parameters)
        // this Factor denotes the Length of the TangentLine of the Curve (a proportion of the X-distance from StartPoint to EndPoint)
        // finally from this Length and the calculated Angles we get the coordinates of the Control Points
        const factorStart: number = Math.min(0.5, Math.max(0.1, 1.7 * startAngle / 80 * heightFactor * Math.pow(Math.max(heightWidthRatio, 0.05), 0.4)));
        const factorEnd: number = Math.min(0.5, Math.max(0.1, 1.7 * (-endAngle) / 80 * heightFactor * Math.pow(Math.max(heightWidthRatio, 0.05), 0.4)));

        const startControlPoint: PointF2D = new PointF2D();
        startControlPoint.x = endX * factorStart * Math.cos(startAngle * GraphicalSlur.degreesToRadiansFactor);
        startControlPoint.y = endX * factorStart * Math.sin(startAngle * GraphicalSlur.degreesToRadiansFactor);

        const endControlPoint: PointF2D = new PointF2D();
        endControlPoint.x = endX - (endX * factorEnd * Math.cos(endAngle * GraphicalSlur.degreesToRadiansFactor));
        endControlPoint.y = -(endX * factorEnd * Math.sin(endAngle * GraphicalSlur.degreesToRadiansFactor));
        if (staffScale !== 1) {
            // See SlurHeightStaffScaleExponent. The skyline and obstacles are scaled already.
            //   Clamp to 0..1 by comparison, since Math.min/max would keep NaN.
            const requestedExponent: number = this.rules.SlurHeightStaffScaleExponent;
            const exponent: number = requestedExponent > 1 ? 1 : requestedExponent >= 0 ? requestedExponent : 0;
            const heightScale: number = Math.pow(staffScale, exponent);
            startControlPoint.y *= heightScale;
            endControlPoint.y *= heightScale;
        }
        // Flatten long/steep slurs so they don't arc far higher than the notes/objects they actually span
        // (issue #1466). The cubic bezier's apex (its highest point above the start-end line) is determined by the
        // control point heights; cap it to a small margin above the highest spanned object, keeping the start/end
        // angles (so the slur still leaves the notes at the same steep angle, but flattens quickly after).
        if (this.rules.SlurFlattenToObstacle) {
            const requiredHeight: number = Math.max(0, this.getPointListMaxY(points)); // highest object above the start-end line
            // graceful minimum arc so slurs over flat passages aren't flattened into near-straight lines.
            // Grows with sqrt(width) (not linearly) so that WIDE slurs stay proportionally flat instead of
            // ballooning: a linear floor let e.g. a system-spanning slur over flat notes arc ~8 units high.
            const minArc: number = Math.min(this.rules.SlurFlattenMaxMinArcHeight * staffScale,
                                            this.rules.SlurFlattenMinArcWidthFactor * staffScale * Math.sqrt(endX));
            const targetApex: number = Math.max(requiredHeight + this.rules.SlurFlattenToObstacleMargin * staffScale, minArc);
            let apex: number = 0;
            // the bezier's y at parameter t only depends on the control points' y (start/end points are on the x-axis here)
            for (let t: number = 0.1; t <= 0.9; t += 0.1) {
                const mt: number = 1 - t;
                apex = Math.max(apex, 3 * mt * mt * t * startControlPoint.y + 3 * mt * t * t * endControlPoint.y);
            }
            if (apex > targetApex && apex > 0.0001) {
                const scale: number = targetApex / apex; // apex scales linearly with the control point heights
                startControlPoint.x *= scale;
                startControlPoint.y *= scale;
                endControlPoint.x = endX - (endX - endControlPoint.x) * scale;
                endControlPoint.y *= scale;
            }
        }
        this.softenControlPoints(startControlPoint, endControlPoint, staffScale);
        return {startControlPoint: startControlPoint, endControlPoint: endControlPoint};
    }

    /**
     * Moves the control points together until their heights fall within the scaled distance limit.
     * A step changes their difference by 2 * staffScale and can cross a narrower band.
     * Move to the nearest edge if a step crosses the band or stops making progress, to avoid oscillation.
     * If more than maxSofteningSteps steps remain, it moves straight to the near edge.
     * @param startControlPoint the start control point, its y changed in place
     * @param endControlPoint the end control point, its y changed in place
     * @param staffScale the scale of the slur's staff (see Staff.Scale)
     */
    private softenControlPoints(startControlPoint: PointF2D, endControlPoint: PointF2D, staffScale: number): void {
        const maximumDistance: number = this.rules.SlurMaximumYControlPointDistance;
        if (!(maximumDistance > 0)) {
            return; // unset. A limit <= 0 has no band to stop in.
        }
        const limit: number = maximumDistance * staffScale;
        if (![limit, startControlPoint.y, endControlPoint.y].every(Number.isFinite)) {
            return;
        }
        let controlPointYDiff: number = startControlPoint.y - endControlPoint.y;
        while (Math.abs(controlPointYDiff) > limit) {
            const step: number = controlPointYDiff < 0 ? staffScale : -staffScale;
            const nextDiff: number = (startControlPoint.y + step) - (endControlPoint.y - step);
            if ((nextDiff * controlPointYDiff < 0 && Math.abs(nextDiff) > limit) || nextDiff === controlPointYDiff ||
                Math.abs(controlPointYDiff) / (2 * staffScale) > GraphicalSlur.maxSofteningSteps) {
                // see the method's comment
                const shiftPerPoint: number = (Math.abs(controlPointYDiff) - limit) / 2;
                startControlPoint.y += Math.sign(step) * shiftPerPoint;
                endControlPoint.y -= Math.sign(step) * shiftPerPoint;
                return;
            }
            startControlPoint.y += step;
            endControlPoint.y -= step;
            controlPointYDiff = startControlPoint.y - endControlPoint.y;
        }
    }

    /**
     * This method calculates the angles for the Curve's Tangent Lines.
     * @param leftAngle
     * @param rightAngle
     * @param startLineSlope
     * @param endLineSlope
     * @param maxAngle
     */
    private calculateAngles(minAngle: number, startLineSlope: number, endLineSlope: number, maxAngle: number):
    {startAngle: number, endAngle: number} {
        // calculate Angles from the calculated Slopes, adding also a given angle
        const angle: number = 20;

        let calculatedStartAngle: number = Math.atan(startLineSlope) / GraphicalSlur.degreesToRadiansFactor;
        if (startLineSlope > 0) {
            calculatedStartAngle += angle;
        } else {
            calculatedStartAngle -= angle;
        }

        let calculatedEndAngle: number = Math.atan(endLineSlope) / GraphicalSlur.degreesToRadiansFactor;
        if (endLineSlope < 0) {
            calculatedEndAngle -= angle;
        } else {
            calculatedEndAngle += angle;
        }

        // +/- 80 is the max/min allowed Angle
        const leftAngle: number = Math.min(Math.max(minAngle, calculatedStartAngle), maxAngle);
        const rightAngle: number = Math.max(Math.min(-minAngle, calculatedEndAngle), -maxAngle);
        return {"startAngle": leftAngle, "endAngle": rightAngle};
    }

    private static degreesToRadiansFactor: number = Math.PI / 180;
}
