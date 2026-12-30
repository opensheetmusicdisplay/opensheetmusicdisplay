import { LinkedVoice } from "../VoiceData/LinkedVoice";
import { Voice } from "../VoiceData/Voice";
import { MusicSheet } from "../MusicSheet";
import { VoiceEntry, StemDirectionType } from "../VoiceData/VoiceEntry";
import { Note, TremoloBetweenNotes, TremoloInfo } from "../VoiceData/Note";
import { SourceMeasure } from "../VoiceData/SourceMeasure";
import { SourceStaffEntry } from "../VoiceData/SourceStaffEntry";
import { Beam } from "../VoiceData/Beam";
import { Tie } from "../VoiceData/Tie";
import { TieTypes } from "../../Common/Enums/";
import { Tuplet } from "../VoiceData/Tuplet";
import { Fraction } from "../../Common/DataObjects/Fraction";
import { IXmlElement } from "../../Common/FileIO/Xml";
import { ITextTranslation } from "../Interfaces/ITextTranslation";
import { LyricsReader } from "../ScoreIO/MusicSymbolModules/LyricsReader";
import { MusicSheetReadingException } from "../Exceptions";
import { AccidentalEnum } from "../../Common/DataObjects/Pitch";
import { NoteEnum } from "../../Common/DataObjects/Pitch";
import { Staff } from "../VoiceData/Staff";
import { StaffEntryLink } from "../VoiceData/StaffEntryLink";
import { VerticalSourceStaffEntryContainer } from "../VoiceData/VerticalSourceStaffEntryContainer";
import { log } from "../../Common/Logging";
import { Pitch } from "../../Common/DataObjects/Pitch";
import { IXmlAttribute } from "../../Common/FileIO/Xml";
import { CollectionUtil } from "../../Util/CollectionUtil";
import { ArticulationReader } from "./MusicSymbolModules/ArticulationReader";
import { SlurReader } from "./MusicSymbolModules/SlurReader";
import { Notehead } from "../VoiceData/Notehead";
import { Arpeggio, ArpeggioType } from "../VoiceData/Arpeggio";
import { NoteType, NoteTypeHandler } from "../VoiceData/NoteType";
import { TabNote, TabBendSegment } from "../VoiceData/TabNote";
import { PlacementEnum } from "../VoiceData/Expressions/AbstractExpression";
import { ReaderPluginManager } from "./ReaderPluginManager";
import { Instrument } from "../Instrument";

export class VoiceGenerator {
  constructor(pluginManager: ReaderPluginManager, staff: Staff, voiceId: number, slurReader: SlurReader, mainVoice: Voice = undefined) {
    this.staff = staff;
    this.instrument = staff.ParentInstrument;
    this.musicSheet = this.instrument.GetMusicSheet;
    this.slurReader = slurReader;
    this.pluginManager = pluginManager;
    if (mainVoice) {
      this.voice = new LinkedVoice(this.instrument, voiceId, mainVoice);
    } else {
      this.voice = new Voice(this.instrument, voiceId);
    }
    this.instrument.Voices.push(this.voice); // apparently necessary for cursor.next(), for "cursor with hidden instrument" test
    this.staff.Voices.push(this.voice);
    this.lyricsReader = new LyricsReader(this.musicSheet);
    this.articulationReader = new ArticulationReader(this.musicSheet.Rules);
  }

  public pluginManager: ReaderPluginManager; // currently only used in audio player
  private slurReader: SlurReader;
  private lyricsReader: LyricsReader;
  private articulationReader: ArticulationReader;
  private musicSheet: MusicSheet;
  private voice: Voice;
  private currentVoiceEntry: VoiceEntry;
  private currentNote: Note;
  private currentMeasure: SourceMeasure;
  private currentStaffEntry: SourceStaffEntry;
  private staff: Staff;
  private instrument: Instrument;
  // private lastBeamTag: string = "";
  private openBeams: Beam[] = []; // works like a stack, with push and pop
  private beamNumberOffset: number = 0;
  private get openTieDict(): { [_: number]: Tie } { return this.staff.openTieDict; }
  private currentOctaveShift: number = 0;
  private tupletDict: { [_: number]: Tuplet } = {};
  private openTupletNumber: number = 0;
  /** The last tremolo between (two) notes started in this voice, awaiting its stop note. */
  private openTremoloBetweenNotes: TremoloBetweenNotes;
  /** The beam of the chord whose part on another staff continueChordInStaffEntry() just created: the part's first note joins it. */
  private chordPartBeam: Beam;
  /** The tuplet of the chord whose part on another staff continueChordInStaffEntry() created, if its first note is in one: the
   *  part's notes join it, also after the first note stopped it (see handleTimeModificationNode()). */
  private chordPartTuplet: Tuplet;
  /** The numbers of this voice's slurs that started on a grace note and whose stop wasn't read yet. Vexflow draws those, from
   *  the grace notes to their main note (see VoiceEntry.GraceSlur), so their start isn't read. Their stop, on a later grace
   *  note or on the main note, isn't read either: it would end no open slur and wait as the end of a cross-staff slur, which
   *  another staff's slur with the same number, starting in the measure, would then take
   *  (test_slur_grace_notes_number_of_other_staff.musicxml). A main note that starts a slur with the number takes it over. */
  private graceSlurStartNumbers: Set<string> = new Set();

  public get GetVoice(): Voice {
    return this.voice;
  }

  public get OctaveShift(): number {
    return this.currentOctaveShift;
  }

  public set OctaveShift(value: number) {
    this.currentOctaveShift = value;
  }

  /**
   * Create new [[VoiceEntry]], add it to given [[SourceStaffEntry]] and if given so, to [[Voice]].
   * @param musicTimestamp
   * @param parentStaffEntry
   * @param addToVoice
   * @param isGrace States whether the new VoiceEntry (only) has grace notes
   */
  public createVoiceEntry(musicTimestamp: Fraction, parentStaffEntry: SourceStaffEntry, addToVoice: boolean,
                          isGrace: boolean = false, graceNoteSlash: boolean = false, graceSlur: boolean = false): void {
    this.chordPartBeam = undefined;
    this.chordPartTuplet = undefined;
    this.currentVoiceEntry = new VoiceEntry(musicTimestamp.clone(), this.voice, parentStaffEntry, isGrace, graceNoteSlash, graceSlur);
    if (addToVoice) {
      this.voice.VoiceEntries.push(this.currentVoiceEntry);
    }
  }

  /**
   * Continues the current chord with a note on another staff than the chord's previous note (<chord/> with another
   * <staff>), e.g. a piano chord split between the staves of the two hands: makes the chord's voice entry in the staff
   * entry of that staff the current one, creating it if needed. So each staff draws its part of the chord, with a stem of
   * its own (a stem from one staff to the other isn't drawn), and a new part's first note joins the chord's beam, its notes
   * the chord's tuplet. Does nothing for a note on the staff of the chord's previous note.
   * @param staffEntry The staff entry of the note's staff at the chord's timestamp.
   */
  public continueChordInStaffEntry(staffEntry: SourceStaffEntry): void {
    const chordVoiceEntry: VoiceEntry = this.currentVoiceEntry;
    if (!chordVoiceEntry || chordVoiceEntry.ParentSourceStaffEntry === staffEntry ||
        chordVoiceEntry.Timestamp.RealValue !== staffEntry.Timestamp?.RealValue) {
      return;
    }
    const part: VoiceEntry = staffEntry.VoiceEntries.find((voiceEntry: VoiceEntry) => voiceEntry.ParentVoice === this.voice && !voiceEntry.IsGrace);
    if (part) {
      this.currentVoiceEntry = part;
      return;
    }
    this.createVoiceEntry(chordVoiceEntry.Timestamp, staffEntry, true);
    this.chordPartBeam = chordVoiceEntry.Notes[0]?.NoteBeam;
    this.chordPartTuplet = chordVoiceEntry.Notes[0]?.NoteTuplet;
  }

  /**
   * Create [[Note]]s and handle Lyrics, Articulations, Beams, Ties, Slurs, Tuplets.
   * @param noteNode
   * @param noteDuration
   * @param divisions
   * @param restNote
   * @param parentStaffEntry
   * @param parentMeasure
   * @param measureStartAbsoluteTimestamp
   * @param maxTieNoteFraction
   * @param chord
   * @param octavePlusOne Software like Guitar Pro gives one octave too low, so we need to add one
   * @param printObject whether the note should be rendered (true) or invisible (false)
   * @returns {Note}
   */
  public read(noteNode: IXmlElement, noteDuration: Fraction, typeDuration: Fraction, noteTypeXml: NoteType, normalNotes: number, restNote: boolean,
              parentStaffEntry: SourceStaffEntry, parentMeasure: SourceMeasure,
              measureStartAbsoluteTimestamp: Fraction, maxTieNoteFraction: Fraction, chord: boolean, octavePlusOne: boolean,
              printObject: boolean, isCueNote: boolean, isGraceNote: boolean, stemDirectionXml: StemDirectionType, tremoloInfo: TremoloInfo,
              stemColorXml: string, noteheadColorXml: string,
              dotsXml: number): Note {
    this.currentStaffEntry = parentStaffEntry;
    this.currentMeasure = parentMeasure;
    //log.debug("read called:", restNote);

    try {
      this.currentNote = restNote
        ? this.addRestNote(noteNode.element("rest"), noteDuration, noteTypeXml, typeDuration, normalNotes, printObject, isCueNote, noteheadColorXml)
        : this.addSingleNote(noteNode, noteDuration, noteTypeXml, typeDuration, normalNotes, chord, octavePlusOne,
                             printObject, isCueNote, isGraceNote, stemDirectionXml, tremoloInfo, stemColorXml, noteheadColorXml);
      this.currentNote.DotsXml = dotsXml;
      // read lyrics
      const lyricElements: IXmlElement[] = noteNode.elements("lyric");
      if (this.lyricsReader !== undefined && lyricElements.length > 0) {
        this.lyricsReader.addLyricEntry(lyricElements, this.currentVoiceEntry);
        this.voice.Parent.HasLyrics = true;
      }
      let hasTupletCommand: boolean = false;
      const notationNode: IXmlElement = noteNode.element("notations");
      if (notationNode) {
        // read articulations
        if (this.articulationReader) {
          this.readArticulations(notationNode, this.currentVoiceEntry, this.currentNote);
        }
        // read slurs
        const slurElements: IXmlElement[] = notationNode.elements("slur");
        const slideElements: IXmlElement[] = notationNode.elements("slide");
        const glissElements: IXmlElement[] = notationNode.elements("glissando");
        if (this.slurReader !== undefined &&
            (slurElements.length > 0 || slideElements.length > 0 || glissElements.length > 0) &&
            !this.currentNote.ParentVoiceEntry.IsGrace) {
          this.slurReader.addSlur(this.withoutGraceSlurStops(slurElements), this.currentNote);
          for (const startNumber of this.slurStartNumbers(slurElements)) {
            this.graceSlurStartNumbers.delete(startNumber);
          }
          if (slideElements.length > 0) {
            this.slurReader.addSlur(slideElements, this.currentNote);
          }
          if (glissElements.length > 0) {
            this.slurReader.addSlur(glissElements, this.currentNote);
          }
        } else if (this.slurReader !== undefined && this.currentNote.ParentVoiceEntry.IsGrace) {
          // A slur that starts on a grace note is drawn by VexFlow, from the grace notes to their main note (see VoiceEntry.GraceSlur).
          //   One that stops on a grace note (e.g. from a trilled note to its termination) is read like any other slur, unless
          //   it started on an earlier grace note (see graceSlurStartNumbers).
          const slurStopElements: IXmlElement[] = this.withoutGraceSlurStops(slurElements)
            .filter((slurElement: IXmlElement) => slurElement.attribute("type")?.value === "stop");
          if (slurStopElements.length > 0) {
            this.slurReader.addSlur(slurStopElements, this.currentNote);
          }
          for (const startNumber of this.slurStartNumbers(slurElements)) {
            this.graceSlurStartNumbers.add(startNumber);
          }
        }
        // read Tuplets
        const tupletElements: IXmlElement[] = notationNode.elements("tuplet");
        if (tupletElements.length > 0) {
          this.openTupletNumber = this.addTuplet(noteNode, tupletElements);
          hasTupletCommand = true;
        }
        // check for Arpeggios
        const arpeggioNode: IXmlElement = notationNode.element("arpeggiate");
        if (arpeggioNode !== undefined) {
          let currentArpeggio: Arpeggio;
          if (this.currentVoiceEntry.Arpeggio) { // add note to existing Arpeggio
            currentArpeggio = this.currentVoiceEntry.Arpeggio;
          } else { // create new Arpeggio
            let arpeggioAlreadyExists: boolean = false;
            for (const voiceEntry of this.currentStaffEntry.VoiceEntries) {
              if (voiceEntry.Arpeggio) {
                arpeggioAlreadyExists = true;
                currentArpeggio = voiceEntry.Arpeggio;
                // TODO handle multiple arpeggios across multiple voices at same timestamp

                // this.currentVoiceEntry.Arpeggio = currentArpeggio; // register the arpeggio in the current voice entry as well?
                //   but then we duplicate information, and may have to take care not to render it multiple times

                // we already have an arpeggio in another voice, at the current timestamp. add the notes there.
                break;
              }
            }
            if (!arpeggioAlreadyExists) {
                let arpeggioType: ArpeggioType = ArpeggioType.ARPEGGIO_DIRECTIONLESS;
                const directionAttr: Attr = arpeggioNode.attribute("direction");
                if (directionAttr) {
                  switch (directionAttr.value) {
                    case "up":
                      arpeggioType = ArpeggioType.ROLL_UP;
                      break;
                    case "down":
                      arpeggioType = ArpeggioType.ROLL_DOWN;
                      break;
                    default:
                      arpeggioType = ArpeggioType.ARPEGGIO_DIRECTIONLESS;
                  }
                }

                currentArpeggio = new Arpeggio(this.currentVoiceEntry, arpeggioType);
                this.currentVoiceEntry.Arpeggio = currentArpeggio;
            }
          }
          currentArpeggio.addNote(this.currentNote);
        }
        // check for Ties - must be the last check
        const tiedNodeList: IXmlElement[] = notationNode.elements("tied");
        if (tiedNodeList.length > 0) {
          this.addTie(tiedNodeList, measureStartAbsoluteTimestamp, maxTieNoteFraction, TieTypes.SIMPLE);
        }
        //"check for slides, they are the same as Ties but with a different connection"
        //  correction: slide can have a different end note (e.g. guitar) -> should be handled like slur rather than tie
        // const slideNodeList: IXmlElement[] = notationNode.elements("slide");
        // if (slideNodeList.length > 0) {
        //   this.addTie(slideNodeList, measureStartAbsoluteTimestamp, maxTieNoteFraction, TieTypes.SLIDE);
        // }
        //check for guitar specific symbols:
        const technicalNode: IXmlElement = notationNode.element("technical");
        if (technicalNode) {
          const hammerNodeList: IXmlElement[] = technicalNode.elements("hammer-on");
          if (hammerNodeList.length > 0) {
            this.addTie(hammerNodeList, measureStartAbsoluteTimestamp, maxTieNoteFraction, TieTypes.HAMMERON);
          }
          const pulloffNodeList: IXmlElement[] = technicalNode.elements("pull-off");
          if (pulloffNodeList.length > 0) {
            this.addTie(pulloffNodeList, measureStartAbsoluteTimestamp, maxTieNoteFraction, TieTypes.PULLOFF);
          }
        }

        // remove open ties, if there is already a gap between the last tie note and now.
        // TODO this deletes valid ties, see #1097
        // const openTieDict: { [_: number]: Tie } = this.openTieDict;
        // for (const key in openTieDict) {
        //   if (openTieDict.hasOwnProperty(key)) {
        //     const tie: Tie = openTieDict[key];
        //     if (Fraction.plus(tie.StartNote.ParentStaffEntry.Timestamp, tie.Duration).lt(this.currentStaffEntry.Timestamp)) {
        //       delete openTieDict[key];
        //     }
        //   }
        // }
      }
      // time-modification yields tuplet in currentNote
      // mustn't execute method, if this is the Note where the Tuplet has been created
      if (noteNode.element("time-modification") !== undefined && !hasTupletCommand) {
        this.handleTimeModificationNode(noteNode);
      }
    } catch (err) {
      log.warn(err);
      const errorMsg: string = ITextTranslation.translateText(
        "ReaderErrorMessages/NoteError", "Ignored erroneous Note."
      );
      this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
      this.musicSheet.SheetErrors.pushMeasureError(err?.message ?? String(err));
    }

    return this.currentNote;
  }

  /**
   * Create a new [[StaffEntryLink]] and sets the currenstStaffEntry accordingly.
   * @param index
   * @param currentStaff
   * @param currentStaffEntry
   * @param currentMeasure
   * @returns {SourceStaffEntry}
   */
  public checkForStaffEntryLink(index: number, currentStaff: Staff, currentStaffEntry: SourceStaffEntry, currentMeasure: SourceMeasure): SourceStaffEntry {
    const staffEntryLink: StaffEntryLink = new StaffEntryLink(this.currentVoiceEntry);
    staffEntryLink.LinkStaffEntries.push(currentStaffEntry);
    currentStaffEntry.Link = staffEntryLink;
    const linkMusicTimestamp: Fraction = this.currentVoiceEntry.Timestamp.clone();
    const verticalSourceStaffEntryContainer: VerticalSourceStaffEntryContainer = currentMeasure.getVerticalContainerByTimestamp(linkMusicTimestamp);
    currentStaffEntry = verticalSourceStaffEntryContainer.StaffEntries[index];
    if (!currentStaffEntry) {
      currentStaffEntry = new SourceStaffEntry(verticalSourceStaffEntryContainer, currentStaff);
      verticalSourceStaffEntryContainer.StaffEntries[index] = currentStaffEntry;
    }
    currentStaffEntry.VoiceEntries.push(this.currentVoiceEntry);
    staffEntryLink.LinkStaffEntries.push(currentStaffEntry);
    currentStaffEntry.Link = staffEntryLink;
    return currentStaffEntry;
  }

  public checkForOpenBeam(): void {
    if (this.openBeams.length > 0 && this.currentNote) {
      this.handleOpenBeam();
    }
  }

  /** Check/delete open ties that don't exceed measure duration. Currently unused as it's incorrect, see below. */
  public checkOpenTies(): void {
    const openTieDict: { [key: number]: Tie } = this.openTieDict;
    for (const key in openTieDict) {
      if (openTieDict.hasOwnProperty(key)) {
        const tie: Tie = openTieDict[key];
        if (Fraction.plus(tie.StartNote.ParentStaffEntry.Timestamp, tie.Duration)
          .lt(tie.StartNote.SourceMeasure.Duration)) {
          delete openTieDict[key];
          // TODO the assumption that an open tie can be deleted if it doesn't exceed the measure duration is incorrect,
          //   see #1530 or Mozart K570 measure 42, simplified into test sample test_tie_missing_k570.musicxml
        }
      }
    }
  }

  public hasVoiceEntry(): boolean {
    return this.currentVoiceEntry !== undefined;
  }

  /** The slur elements without the stops of the slurs that started on a grace note, which are no longer open after this
   *  (see graceSlurStartNumbers). */
  private withoutGraceSlurStops(slurElements: IXmlElement[]): IXmlElement[] {
    return slurElements.filter((slurElement: IXmlElement) => slurElement.attribute("type")?.value !== "stop" ||
      !this.graceSlurStartNumbers.delete(this.slurNumber(slurElement)));
  }

  /** The numbers of the slurs that start in the slur elements. */
  private slurStartNumbers(slurElements: IXmlElement[]): string[] {
    return slurElements.filter((slurElement: IXmlElement) => slurElement.attribute("type")?.value === "start")
      .map((slurElement: IXmlElement) => this.slurNumber(slurElement));
  }

  private slurNumber(slurElement: IXmlElement): string {
    return slurElement.attribute("number")?.value ?? "1";
  }

  private readArticulations(notationNode: IXmlElement, currentVoiceEntry: VoiceEntry, currentNote: Note): void {
    const articNode: IXmlElement = notationNode.element("articulations");
    if (articNode) {
      this.articulationReader.addArticulationExpression(articNode, currentVoiceEntry);
    }
    const fermaNode: IXmlElement = notationNode.element("fermata");
    if (fermaNode) {
      this.articulationReader.addFermata(fermaNode, currentVoiceEntry);
    }
    const tecNode: IXmlElement = notationNode.element("technical");
    if (tecNode) {
      this.articulationReader.addTechnicalArticulations(tecNode, currentVoiceEntry, currentNote);
    }
    const ornaNode: IXmlElement = notationNode.element("ornaments");
    if (ornaNode) {
      this.articulationReader.addOrnament(ornaNode, currentVoiceEntry);
      // const tremoloNode: IXmlElement = ornaNode.element("tremolo");
      // tremolo should be and is added per note, not per VoiceEntry. see addSingleNote()
    }

  }

  /**
   * Create a new [[Note]] and adds it to the currentVoiceEntry
   * @param node
   * @param noteDuration
   * @param divisions
   * @param chord
   * @param octavePlusOne Software like Guitar Pro gives one octave too low, so we need to add one
   * @returns {Note}
   */
  private addSingleNote(node: IXmlElement, noteDuration: Fraction, noteTypeXml: NoteType, typeDuration: Fraction,
                        normalNotes: number, chord: boolean, octavePlusOne: boolean,
                        printObject: boolean, isCueNote: boolean, isGraceNote: boolean, stemDirectionXml: StemDirectionType, tremoloInfo: TremoloInfo,
                        stemColorXml: string, noteheadColorXml: string): Note {
    //log.debug("addSingleNote called");
    let noteAlter: number = 0;
    let accidentalValue: string;
    let accidentalParentheses: boolean = false;
    let accidentalBracket: boolean = false;
    let noteAccidental: AccidentalEnum = AccidentalEnum.NONE;
    let noteStep: NoteEnum = NoteEnum.C;
    let displayStepUnpitched: NoteEnum = NoteEnum.C;
    let noteOctave: number = 0;
    let displayOctaveUnpitched: number = 0;
    let playbackInstrumentId: string = undefined;
    let noteheadShapeXml: string = undefined;
    let noteheadFilledXml: boolean = undefined; // if undefined, the final filled parameter will be calculated from duration
    let invalidStepElement: IXmlElement = undefined;

    const xmlnodeElementsArr: IXmlElement[] = node.elements();
    for (let idx: number = 0, len: number = xmlnodeElementsArr.length; idx < len; ++idx) {
      const noteElement: IXmlElement = xmlnodeElementsArr[idx];
      try {
        if (noteElement.name === "pitch") {
          const noteElementsArr: IXmlElement[] = noteElement.elements();
          for (let idx2: number = 0, len2: number = noteElementsArr.length; idx2 < len2; ++idx2) {
            const pitchElement: IXmlElement = noteElementsArr[idx2];
            noteheadShapeXml = undefined; // reinitialize for each pitch
            noteheadFilledXml = undefined;
            try {
              if (pitchElement.name === "step") {
                const step: NoteEnum = this.readStep(pitchElement);
                if (step === undefined) { // don't replace undefined check
                  invalidStepElement = pitchElement; // the note is left out, see below
                } else {
                  noteStep = step;
                }
              } else if (pitchElement.name === "alter") {
                noteAlter = parseFloat(pitchElement.value);
                if (isNaN(noteAlter)) {
                  const errorMsg: string = ITextTranslation.translateText(
                    "ReaderErrorMessages/NoteAlterationError", "Invalid alteration while reading note."
                  );
                  this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
                  throw new MusicSheetReadingException(errorMsg, undefined);
                }
                noteAccidental = Pitch.AccidentalFromHalfTones(noteAlter); // potentially overwritten by "accidental" noteElement
              } else if (pitchElement.name === "octave") {
                noteOctave = parseInt(pitchElement.value, 10);
                if (isNaN(noteOctave)) {
                  const errorMsg: string = ITextTranslation.translateText(
                    "ReaderErrorMessages/NoteOctaveError", "Invalid octave value while reading note."
                  );
                  this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
                  throw new MusicSheetReadingException(errorMsg, undefined);
                }
              }
            } catch (ex) {
              log.info("VoiceGenerator.addSingleNote read Step: ", ex.message);
            }

          }
        } else if (noteElement.name === "accidental") {
          accidentalValue = noteElement.value;
          const parenthesesXml: string = noteElement.attribute("parentheses")?.value;
          const bracketXml: string = noteElement.attribute("bracket")?.value;
          accidentalParentheses = parenthesesXml === "yes";
          accidentalBracket = bracketXml === "yes";
          if (parenthesesXml === undefined && bracketXml === undefined && this.musicSheet.Rules.RenderCautionaryAccidentalsInParentheses) {
            accidentalParentheses = noteElement.attribute("cautionary")?.value === "yes"; // as MuseScore reads it
          }
          if (accidentalValue === "natural") {
            noteAccidental = AccidentalEnum.NATURAL;
            // following accidentals: ambiguous in alter value
          } else if (accidentalValue === "slash-flat") {
            noteAccidental = AccidentalEnum.SLASHFLAT;
          } else if (accidentalValue === "slash-quarter-sharp") {
            noteAccidental = AccidentalEnum.SLASHQUARTERSHARP;
          } else if (accidentalValue === "slash-sharp") {
            noteAccidental = AccidentalEnum.SLASHSHARP;
          } else if (accidentalValue === "double-slash-flat") {
            noteAccidental = AccidentalEnum.DOUBLESLASHFLAT;
          } else if (accidentalValue === "sori") {
            noteAccidental = AccidentalEnum.SORI;
          } else if (accidentalValue === "koron") {
            noteAccidental = AccidentalEnum.KORON;
          }
        } else if (noteElement.name === "unpitched") {
          const displayStepElement: IXmlElement = noteElement.element("display-step");
          const octave: IXmlElement = noteElement.element("display-octave");
          const stafflineCount: number = this.currentStaffEntry.ParentStaff.StafflineCount;
          if (octave) {
            noteOctave = parseInt(octave.value, 10);
            displayOctaveUnpitched = noteOctave - 3;
            if (octavePlusOne) {
              noteOctave += 1;
            }
            if (stafflineCount === 1) {
              displayOctaveUnpitched += 1;
            }
          }
          if (displayStepElement) {
            const step: NoteEnum = this.readStep(displayStepElement);
            if (step === undefined) {
              invalidStepElement = displayStepElement; // the note is left out, see below
              continue;
            }
            noteStep = step;
            let octaveShift: number = 0;
            let noteValueShift: number = this.musicSheet.Rules.PercussionXMLDisplayStepNoteValueShift;
            if (stafflineCount === 1) {
              noteValueShift -= 3; // for percussion one line scores, we need to set the notes 3 lines lower
            } else if (stafflineCount > 1 && stafflineCount < 5) {
              // MusicXML counts the lines up from E4, the bottom line of a treble staff,
              //   but VexFlowMeasure.setLineNumber() draws 2-4 lines from G4 up.
              noteValueShift += 2;
            }
            [displayStepUnpitched, octaveShift] = Pitch.lineShiftFromNoteEnum(noteStep, noteValueShift);
            displayOctaveUnpitched += octaveShift;
          }
        } else if (noteElement.name === "instrument") {
          if (noteElement.firstAttribute) {
            playbackInstrumentId = noteElement.firstAttribute.value;
          }
        } else if (noteElement.name === "notehead") {
          noteheadShapeXml = noteElement.value;
          if (noteElement.attribute("filled")) {
            noteheadFilledXml = noteElement.attribute("filled").value === "yes";
          }
        }
      } catch (ex) {
        log.info("VoiceGenerator.addSingleNote: ", ex);
      }
    }

    if (invalidStepElement) {
      // No note without a step (a note of any other step would be a guess, and one without can't be drawn):
      //   read() leaves the note out and adds the message to the measure's errors.
      throw this.createInvalidStepError(invalidStepElement);
    }
    noteOctave -= Pitch.OctaveXmlDifference;
    const pitch: Pitch = new Pitch(noteStep, noteOctave, noteAccidental, accidentalValue);
    const noteLength: Fraction = Fraction.createFromFraction(noteDuration);
    let note: Note = undefined;
    let stringNumber: number = -1; //1 to always recognize as valid tab note
    let fretNumber: number = -1; //0 to always recognize as valid tab note
    const bends: TabBendSegment[] = [];
    // check for guitar tabs:
    // InstrumentReader already combines repeated notations into the first block.
    const notationNode: IXmlElement = node.element("notations");
    if (notationNode) {
      for (const technicalNode of notationNode.elements("technical")) {
        const stringNode: IXmlElement = technicalNode.element("string");
        if (stringNode) {
          stringNumber = parseInt(stringNode.value, 10);
        }
        const fretNode: IXmlElement = technicalNode.element("fret");
        if (fretNode) {
          fretNumber = parseInt(fretNode.value, 10);
        }
        const bendElementsArr: IXmlElement[] = technicalNode.elements("bend");
        bendElementsArr.forEach(function (bend: IXmlElement): void {
            const bendalterNote: IXmlElement = bend.element("bend-alter");
            const releaseNode: IXmlElement = bend.element("release");
            // a negative bend-alter is a release (MuseScore writes no <release/>), or a pre-bend, marked by <pre-bend/>
            const isPreBend: boolean = bend.element("pre-bend") !== undefined;
            const segment: TabBendSegment = {
              bendalter: parseFloat(bendalterNote.value),
              direction: releaseNode !== undefined || (parseFloat(bendalterNote.value) < 0 && !isPreBend) ? "down" : "up"
            };
            if (isPreBend) {
              segment.preBend = true;
            }
            const timing: TabBendSegment["timing"] = {
              accelerate: bend.attribute("accelerate")?.value,
              beats: bend.attribute("beats")?.value,
              firstBeat: bend.attribute("first-beat")?.value,
              lastBeat: bend.attribute("last-beat")?.value,
              releaseOffset: releaseNode?.attribute("offset")?.value
            };
            if (Object.values(timing).some(value => value !== undefined)) {
              segment.timing = timing;
            }
            bends.push(segment);
          });
      }
    }

    if (stringNumber < 0 || fretNumber < 0) {
      // create normal Note
      note = new Note(this.currentVoiceEntry, this.currentStaffEntry, noteLength, pitch, this.currentMeasure);
    } else {
      // create TabNote
      note = new TabNote(this.currentVoiceEntry, this.currentStaffEntry, noteLength, pitch, this.currentMeasure,
                         stringNumber, fretNumber, bends);
      (note as TabNote).FretVisible = notationNode?.attribute("print-object")?.value !== "no";
      (note as TabNote).FretParentheses = node.element("notehead")?.attribute("parentheses")?.value === "yes";
    }

    this.addNoteInfo(note, noteTypeXml, printObject, isCueNote, normalNotes,
                     displayStepUnpitched, displayOctaveUnpitched,
                     noteheadColorXml, noteheadColorXml);
    note.TypeLength = typeDuration;
    note.IsGraceNote = isGraceNote;
    note.StemDirectionXml = stemDirectionXml; // maybe unnecessary, also in VoiceEntry
    note.TremoloInfo = tremoloInfo;
    if (tremoloInfo?.tremoloBetweenNotesStart || tremoloInfo?.tremoloBetweenNotesStop) {
      this.handleTremoloBetweenNotes(tremoloInfo, note);
    }
    note.PlaybackInstrumentId = playbackInstrumentId;
    note.AccidentalParenthesesXml = accidentalParentheses;
    note.AccidentalBracketXml = accidentalBracket;
    if ((noteheadShapeXml !== undefined && noteheadShapeXml !== "normal") || noteheadFilledXml !== undefined) {
      note.Notehead = new Notehead(note, noteheadShapeXml, noteheadFilledXml);
    } // if normal, leave note head undefined to save processing/runtime
    if (stemDirectionXml === StemDirectionType.None) {
      stemColorXml = "#00000000";  // just setting this to transparent for now
    }
    this.currentVoiceEntry.Notes.push(note);
    this.currentVoiceEntry.StemDirectionXml = stemDirectionXml;
    if (stemColorXml) {
      this.currentVoiceEntry.StemColorXml = stemColorXml;
      this.currentVoiceEntry.StemColor = stemColorXml;
      note.StemColorXml = stemColorXml;
    }
    if (node.elements("beam") && !chord) {
      this.createBeam(node, note);
    } else if (chord && this.chordPartBeam) {
      // the first note of a chord's part on another staff (continueChordInStaffEntry()): in the chord's beam, so that its
      //   staff beams the chords' parts too. Not in the beam's note list, whose positions SecondaryBreakIndices refer to.
      note.NoteBeam = this.chordPartBeam;
      this.chordPartBeam = undefined;
    }
    return note;
  }

  /**
   * Create a new rest note and add it to the currentVoiceEntry.
   * @param noteDuration
   * @param divisions
   * @returns {Note}
   */
  private addRestNote(node: IXmlElement, noteDuration: Fraction, noteTypeXml: NoteType, typeDuration: Fraction,
                      normalNotes: number, printObject: boolean, isCueNote: boolean, noteheadColorXml: string): Note {
    const restFraction: Fraction = Fraction.createFromFraction(noteDuration);
    const displayStepElement: IXmlElement = node.element("display-step");
    const octaveElement: IXmlElement = node.element("display-octave");
    let displayStep: NoteEnum;
    let displayOctave: number;
    let pitch: Pitch = undefined;
    if (displayStepElement && octaveElement) {
        displayStep = this.readStep(displayStepElement);
        if (displayStep === undefined) {
          // the rest stays, at its default position
          const error: Error = this.createInvalidStepError(displayStepElement, "The rest is at its default position.");
          log.warn(error.message);
          this.musicSheet.SheetErrors.pushMeasureError(error.message);
        } else {
          displayOctave = parseInt(octaveElement.value, 10);
          pitch = new Pitch(displayStep, displayOctave, AccidentalEnum.NONE, undefined, true);
        }
    }
    const restNote: Note = new Note(this.currentVoiceEntry, this.currentStaffEntry, restFraction, pitch, this.currentMeasure, true);
    this.addNoteInfo(restNote, noteTypeXml, printObject, isCueNote, normalNotes, displayStep, displayOctave, noteheadColorXml, noteheadColorXml);
    restNote.TypeLength = typeDuration; // needed for tuplet note type information
    //  (e.g. quarter rest - but length different due to tuplet). see MusicSheetCalculator.calculateTupletNumbers()
    this.currentVoiceEntry.Notes.push(restNote);
    if (this.openBeams.length > 0) {
      CollectionUtil.getLastElement(this.openBeams).ExtendedNoteList.push(restNote);
    }
    return restNote;
  }

  /**
   * Returns the step of a <step> or <display-step> element, or undefined if its value isn't one of A to G (in upper or
   * lower case). Not NoteEnum[value]: that is also defined for "toString" (an object's method) and for "0" (the name "C").
   */
  private readStep(stepElement: IXmlElement): NoteEnum {
    const step: string = stepElement.value?.trim().toUpperCase();
    return step?.length === 1 && "CDEFGAB".includes(step) ? NoteEnum[step as keyof typeof NoteEnum] : undefined;
  }

  /**
   * Creates the error for a <step> or <display-step> element that readStep() can't read. Its message names the measure, the
   * part and the value, like InstrumentReader's warnings for a skipped element, e.g.
   * 'Measure 12 of part "Flute" (P1): invalid step "H", a step is one of A to G. The note is left out.'
   * @param consequence what the reader does about it, appended to the message
   */
  private createInvalidStepError(stepElement: IXmlElement, consequence: string = "The note is left out."): MusicSheetReadingException {
    const instrument: Instrument = this.voice.Parent;
    // the measure's number in the file, or its position if that isn't read (the measure is added to the sheet after it's read)
    const measureNumber: string = this.currentMeasure.MeasureNumberXML?.toString() ?? `at position ${this.musicSheet.SourceMeasures.length + 1}`;
    return new MusicSheetReadingException(
      `Measure ${measureNumber} of part "${instrument.Name}" (${instrument.IdString}): ` +
      `invalid ${stepElement.name} "${stepElement.value}", a step is one of A to G. ${consequence}`
    );
  }

  // common for "normal" notes and rest notes
  private addNoteInfo(note: Note, noteTypeXml: NoteType, printObject: boolean, isCueNote: boolean, normalNotes: number,
                      displayStep: NoteEnum, displayOctave: number,
                      noteheadColorXml: string, noteheadColor: string): void {
      // common for normal notes and rest note
      note.NoteTypeXml = noteTypeXml;
      note.PrintObject = printObject;
      note.IsCueNote = isCueNote;
      note.NormalNotes = normalNotes; // how many rhythmical notes the notes replace (e.g. for tuplets), see xml "actual-notes" and "normal-notes"
      note.displayStepUnpitched = displayStep;
      note.displayOctaveUnpitched = displayOctave;
      note.NoteheadColorXml = noteheadColorXml; // color set in Xml, shouldn't be changed.
      note.NoteheadColor = noteheadColorXml; // color currently used
      // add TypeLength for rest notes like with Note?
      // add IsGraceNote for rest notes like with Notes?
      // add PlaybackInstrumentId for rest notes?
    }

  /**
   * Links the start and stop note of a tremolo between (two) notes (XML tremolo type="start"/"stop")
   * via a shared TremoloBetweenNotes object (note.TremoloInfo.tremoloBetweenNotes).
   */
  private handleTremoloBetweenNotes(tremoloInfo: TremoloInfo, note: Note): void {
    const openTremolo: TremoloBetweenNotes = this.openTremoloBetweenNotes;
    if (tremoloInfo.tremoloBetweenNotesStart) {
      if (openTremolo && !openTremolo.stopNote && openTremolo.startNote?.ParentVoiceEntry === note.ParentVoiceEntry) {
        // chord note: the tremolo start was already given on a previous note of this chord
        tremoloInfo.tremoloBetweenNotes = openTremolo;
        return;
      }
      this.openTremoloBetweenNotes = {
        strokes: tremoloInfo.tremoloStrokes,
        startNote: note,
        stopNote: undefined
      };
      tremoloInfo.tremoloBetweenNotes = this.openTremoloBetweenNotes;
    } else if (tremoloInfo.tremoloBetweenNotesStop) {
      if (openTremolo && !openTremolo.stopNote) {
        openTremolo.stopNote = note;
        tremoloInfo.tremoloBetweenNotes = openTremolo;
      } else if (openTremolo?.stopNote?.ParentVoiceEntry === note.ParentVoiceEntry) {
        // chord note: the tremolo stop was already given on a previous note of this chord
        tremoloInfo.tremoloBetweenNotes = openTremolo;
      } else {
        log.debug("VoiceGenerator.handleTremoloBetweenNotes: tremolo stop without preceding tremolo start. ignoring it.");
      }
    }
  }

  /**
   * Handle the currentVoiceBeam.
   * @param node
   * @param note
   */
  private createBeam(node: IXmlElement, note: Note): void {
    try {
      // The primary beam (number 1) first, whatever the element order: a note listing <beam number="2"> before
      //   <beam number="1"> (e.g. a sixteenth triplet inside an eighth beam) was read by its secondary beam, whose
      //   begin closed the primary one, so the beam broke there: the eighth before the triplet and the triplet were
      //   drawn with flags. Stable sort, so the usual order is unchanged.
      const numberOf: (element: IXmlElement) => number = (element: IXmlElement) =>
        parseInt(element.attribute("number")?.value, 10) || 1;
      const sortedBeamNodes: IXmlElement[] = node.elements("beam").slice().sort((a, b) => numberOf(a) - numberOf(b));
      const beamNode: IXmlElement = sortedBeamNodes[0];
      let beamAttr: IXmlAttribute = undefined;
      if (beamNode !== undefined && beamNode.hasAttributes) {
        beamAttr = beamNode.attribute("number");
      }
      if (beamAttr) {
        let beamNumber: number = parseInt(beamAttr.value, 10);
        const mainBeamNode: IXmlElement[] = sortedBeamNodes;
        const currentBeamTag: string = mainBeamNode[0].value;
        if (mainBeamNode) {
          if (currentBeamTag === "begin") {
            if (beamNumber === CollectionUtil.getLastElement(this.openBeams)?.BeamNumber) {
              // beam with same number already existed (error in XML), bump beam number
              this.beamNumberOffset++;
              beamNumber += this.beamNumberOffset;
            } else if (CollectionUtil.getLastElement(this.openBeams)) {
                this.handleOpenBeam();
            }
            this.openBeams.push(new Beam(beamNumber, this.beamNumberOffset));
          } else {
            beamNumber += this.beamNumberOffset;
          }
        }
        let sameVoiceEntry: boolean = false;
        if (!(beamNumber > 0 && beamNumber <= this.openBeams.length) || !this.openBeams[beamNumber - 1]) {
          log.debug("[OSMD] invalid beamnumber"); // this shouldn't happen, probably error in this method
          return;
        }
        for (let idx: number = 0, len: number = this.openBeams[beamNumber - 1].Notes.length; idx < len; ++idx) {
          const beamNote: Note = this.openBeams[beamNumber - 1].Notes[idx];
          if (this.currentVoiceEntry === beamNote.ParentVoiceEntry) {
            sameVoiceEntry = true;
          }
        }
        if (!sameVoiceEntry) {
          const openBeam: Beam = this.openBeams[beamNumber - 1];
          openBeam.addNoteToBeam(note);
          // Detect secondary beam breaks: a higher beam level ends while beam #1 continues.
          // VexFlow's breakSecondaryAt extends the beam TO the break index then stops,
          // so we record the index of the last note in the outgoing secondary group.
          if (currentBeamTag === "continue" && mainBeamNode.length > 1) {
            for (let i: number = 1; i < mainBeamNode.length; i++) {
              if (mainBeamNode[i].value === "end") {
                const noteIndex: number = openBeam.Notes.length - 1;
                if (noteIndex > 0) {
                  openBeam.SecondaryBreakIndices.push(noteIndex);
                }
                break;
              }
            }
          }
          // const lastBeamNote: Note = openBeam.Notes.last();
          // const graceStatusChanged: boolean = (lastBeamNote?.IsCueNote || lastBeamNote?.IsGraceNote) !== (note.IsCueNote) || (note.IsGraceNote);
          if (currentBeamTag === "end") {
            this.endBeam();
          }
        }
      }
    } catch (e) {
      const errorMsg: string = ITextTranslation.translateText(
        "ReaderErrorMessages/BeamError", "Error while reading beam."
      );
      this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
      throw new MusicSheetReadingException("", e);
    }
  }

  private endBeam(): void {
    this.openBeams.pop(); // pop the last open beam from the stack. the latest openBeam will be the one before that now
    this.beamNumberOffset = Math.max(0, this.beamNumberOffset - 1);
  }

  /**
   * Check for open [[Beam]]s at end of [[SourceMeasure]] and closes them explicity.
   */
  private handleOpenBeam(): void {
    const openBeam: Beam = CollectionUtil.getLastElement(this.openBeams);
    if (openBeam.Notes.length === 0) {
      // TODO why is there such a beam? sample: test_percussion_display_step_from_xml
      this.endBeam(); // otherwise beamLastNote.ParentStaffEntry will throw an undefined error
      return;
    }
    if (openBeam.Notes.length === 1) {
      const beamNote: Note = openBeam.Notes[0];
      beamNote.NoteBeam = undefined;
      this.endBeam();
      return;
    }
    if (this.currentNote === CollectionUtil.last(openBeam.Notes)) {
      this.endBeam();
    } else {
      const beamLastNote: Note = CollectionUtil.last(openBeam.Notes);
      const beamLastNoteStaffEntry: SourceStaffEntry = beamLastNote.ParentStaffEntry;
      const horizontalIndex: number = this.currentMeasure.getVerticalContainerIndexByTimestamp(beamLastNoteStaffEntry.Timestamp);
      const verticalIndex: number = beamLastNoteStaffEntry.VerticalContainerParent.StaffEntries.indexOf(beamLastNoteStaffEntry);
      if (horizontalIndex < this.currentMeasure.VerticalSourceStaffEntryContainers.length - 1) {
        const nextStaffEntry: SourceStaffEntry = this.currentMeasure
          .VerticalSourceStaffEntryContainers[horizontalIndex + 1]
          .StaffEntries[verticalIndex];
        if (nextStaffEntry) {
          for (let idx: number = 0, len: number = nextStaffEntry.VoiceEntries.length; idx < len; ++idx) {
            const voiceEntry: VoiceEntry = nextStaffEntry.VoiceEntries[idx];
            if (voiceEntry.ParentVoice === this.voice) {
              const candidateNote: Note = voiceEntry.Notes[0]; // undefined if the entry's note was left out as erroneous
              if (candidateNote?.Length.lte(new Fraction(1, 8))) {
                CollectionUtil.getLastElement(this.openBeams).addNoteToBeam(candidateNote);
                this.endBeam();
              } else {
                this.endBeam();
              }
            }
          }
        }
      } else {
        this.endBeam();
      }
    }
  }

  /**
   * Create a [[Tuplet]].
   * @param node
   * @param tupletNodeList
   * @returns {number}
   */
  private addTuplet(node: IXmlElement, tupletNodeList: IXmlElement[]): number {
    let bracketed: boolean = false; // true if bracket=yes given, otherwise false
    let bracketedXmlValue: boolean = undefined; // Exact xml bracket value given: true for bracket=yes, false for bracket=no, undefined if not given.
    // TODO refactor this to not duplicate lots of code for the cases tupletNodeList.length == 1 and > 1
    if (tupletNodeList !== undefined && tupletNodeList.length > 1) {
      let timeModNode: IXmlElement = node.element("time-modification");
      if (timeModNode) {
        timeModNode = timeModNode.element("actual-notes");
      }
      const tupletNodeListArr: IXmlElement[] = tupletNodeList;
      for (let idx: number = 0, len: number = tupletNodeListArr.length; idx < len; ++idx) {
        const tupletNode: IXmlElement = tupletNodeListArr[idx];
        if (tupletNode !== undefined && tupletNode.attributes()) {
          const bracketAttr: Attr = tupletNode.attribute("bracket");
          if (bracketAttr && bracketAttr.value === "yes") {
            bracketed = true;
            bracketedXmlValue = true;
          } else if (bracketAttr && bracketAttr.value === "no") {
            bracketedXmlValue = false;
          }
          let ratioed: boolean = this.musicSheet.Rules.TupletsRatioed;
          const showNumberAttr: Attr = tupletNode.attribute("show-number");
          if (showNumberAttr && showNumberAttr.value === "both" && this.musicSheet.Rules.TupletsRatioedUseXMLValue) {
            ratioed = true;
          }

          const showNumberNoneGiven: boolean = this.readShowNumberNoneGiven(tupletNode);

          const type: Attr = tupletNode.attribute("type");
          if (type && type.value === "start") {
            let tupletNumber: number = 1;
            if (tupletNode.attribute("number")) {
              tupletNumber = parseInt(tupletNode.attribute("number").value, 10);
            }
            let tupletLabelNumber: number = 0;
            if (timeModNode) {
              tupletLabelNumber = parseInt(timeModNode.value, 10);
              if (isNaN(tupletLabelNumber)) {
                const errorMsg: string = ITextTranslation.translateText(
                  "ReaderErrorMessages/TupletNoteDurationError", "Invalid tuplet note duration."
                );
                this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
                throw new MusicSheetReadingException(errorMsg, undefined);
              }
            }
            // an explicit <tuplet-actual><tuplet-number> overrides the time-modification number (nested tuplets)
            const tupletActualNumber: number = this.readTupletActualNumber(tupletNode);
            if (tupletActualNumber > 0) {
              tupletLabelNumber = tupletActualNumber;
            }

            const tuplet: Tuplet = new Tuplet(tupletLabelNumber, bracketed);
            tuplet.Ratioed = ratioed;
            tuplet.BracketedXmlValue = bracketedXmlValue;
            tuplet.ShowNumberNoneGivenInXml = showNumberNoneGiven;
            //Default to above
            tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
            //If we ever encounter a placement attribute for this tuplet, should override.
            //Even previous placement attributes for the tuplet
            const placementAttr: Attr = tupletNode.attribute("placement");
            if (placementAttr) {
              if (placementAttr.value === "below") {
                tuplet.tupletLabelNumberPlacement = PlacementEnum.Below;
              }
              tuplet.PlacementFromXml = true;
            }
            if (this.tupletDict[tupletNumber]) {
              delete this.tupletDict[tupletNumber];
              if (Object.keys(this.tupletDict).length === 0) {
                this.openTupletNumber = 0;
              } else if (Object.keys(this.tupletDict).length > 1) {
                this.openTupletNumber--;
              }
            }
            this.tupletDict[tupletNumber] = tuplet;
            const subnotelist: Note[] = [];
            subnotelist.push(this.currentNote);
            tuplet.Notes.push(subnotelist);
            tuplet.Fractions.push(this.getTupletNoteDurationFromType(node));
            this.linkNoteToTuplet(this.currentNote, tuplet);
            this.openTupletNumber = tupletNumber;
          } else if (type.value === "stop") {
            let tupletNumber: number = 1;
            if (tupletNode.attribute("number")) {
              tupletNumber = parseInt(tupletNode.attribute("number").value, 10);
            }
            const tuplet: Tuplet = this.tupletDict[tupletNumber];
            if (tuplet) {
              const placementAttr: Attr = tupletNode.attribute("placement");
              if (placementAttr) {
                if (placementAttr.value === "below") {
                  tuplet.tupletLabelNumberPlacement = PlacementEnum.Below;
                }  else {
                  tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
                }
                tuplet.PlacementFromXml = true;
              }
              const subnotelist: Note[] = [];
              subnotelist.push(this.currentNote);
              tuplet.Notes.push(subnotelist);
              //If our placement hasn't been from XML, check all the notes in the tuplet
              //Search for the first non-rest and use it's stem direction
              if (!tuplet.PlacementFromXml) {
                let foundNonRest: boolean = false;
                for (const subList of tuplet.Notes) {
                  for (const note of subList) {
                    if (!note.isRest()) {
                      if(note.StemDirectionXml === StemDirectionType.Down) {
                        tuplet.tupletLabelNumberPlacement = PlacementEnum.Below;
                      } else {
                        tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
                      }
                      foundNonRest = true;
                      break;
                    }
                  }
                  if (foundNonRest) {
                    break;
                  }
                }
              }
              tuplet.Fractions.push(this.getTupletNoteDurationFromType(node));
              this.linkNoteToTuplet(this.currentNote, tuplet);
              delete this.tupletDict[tupletNumber];
              if (Object.keys(this.tupletDict).length === 0) {
                this.openTupletNumber = 0;
              } else if (Object.keys(this.tupletDict).length > 1) {
                this.openTupletNumber--;
              }
            }
          }
        }
      }
    } else if (tupletNodeList[0]) {
      const n: IXmlElement = tupletNodeList[0];
      if (n.hasAttributes) {
        const type: string = n.attribute("type").value;
        let tupletnumber: number = 1;
        if (n.attribute("number")) {
          tupletnumber = parseInt(n.attribute("number").value, 10);
        }
        const noTupletNumbering: boolean = isNaN(tupletnumber);
        const showNumberNoneGiven: boolean = this.readShowNumberNoneGiven(n);

        const bracketAttr: Attr = n.attribute("bracket");
        if (bracketAttr && bracketAttr.value === "yes") {
          bracketed = true;
          bracketedXmlValue = true;
        } else if (bracketAttr && bracketAttr.value === "no") {
          bracketedXmlValue = false;
        }
        let ratioed: boolean = this.musicSheet.Rules.TupletsRatioed;
        const showNumberAttr: Attr = n.attribute("show-number");
        if (showNumberAttr && showNumberAttr.value === "both" && this.musicSheet.Rules.TupletsRatioedUseXMLValue) {
          ratioed = true;
        }
        if (type === "start") {
          let tupletLabelNumber: number = 0;
          let timeModNode: IXmlElement = node.element("time-modification");
          if (timeModNode) {
            timeModNode = timeModNode.element("actual-notes");
          }
          if (timeModNode) {
            tupletLabelNumber = parseInt(timeModNode.value, 10);
            if (isNaN(tupletLabelNumber)) {
              const errorMsg: string = ITextTranslation.translateText(
                "ReaderErrorMessages/TupletNoteDurationError", "Invalid tuplet note duration."
              );
              this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
              throw new MusicSheetReadingException(errorMsg);
            }

          }
          // an explicit <tuplet-actual><tuplet-number> overrides the time-modification number (nested tuplets)
          const tupletActualNumber: number = this.readTupletActualNumber(n);
          if (tupletActualNumber > 0) {
            tupletLabelNumber = tupletActualNumber;
          }
          if (noTupletNumbering) {
            this.openTupletNumber++;
            tupletnumber = this.openTupletNumber;
          }
          let tuplet: Tuplet = this.tupletDict[tupletnumber];
          if (!tuplet) {
            tuplet = this.tupletDict[tupletnumber] = new Tuplet(tupletLabelNumber, bracketed);
            tuplet.Ratioed = ratioed;
            tuplet.BracketedXmlValue = bracketedXmlValue;
            tuplet.ShowNumberNoneGivenInXml = showNumberNoneGiven;
            //Default to above
            tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
          }
          //If we ever encounter a placement attribute for this tuplet, should override.
          //Even previous placement attributes for the tuplet
          const placementAttr: Attr = n.attribute("placement");
          if (placementAttr) {
            if (placementAttr.value === "below") {
              tuplet.tupletLabelNumberPlacement = PlacementEnum.Below;
            } else {
              //Just in case
              tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
            }
            tuplet.PlacementFromXml = true;
          }
          const subnotelist: Note[] = [];
          subnotelist.push(this.currentNote);
          tuplet.Notes.push(subnotelist);
          tuplet.Fractions.push(this.getTupletNoteDurationFromType(node));
          this.linkNoteToTuplet(this.currentNote, tuplet);
          this.openTupletNumber = tupletnumber;
        } else if (type === "stop") {
          if (noTupletNumbering) {
            tupletnumber = this.openTupletNumber;
          }
          const tuplet: Tuplet = this.tupletDict[this.openTupletNumber];
          if (tuplet) {
            const placementAttr: Attr = n.attribute("placement");
            if (placementAttr) {
              if (placementAttr.value === "below") {
                tuplet.tupletLabelNumberPlacement = PlacementEnum.Below;
              } else {
                tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
              }
              tuplet.PlacementFromXml = true;
            }
            const subnotelist: Note[] = [];
            subnotelist.push(this.currentNote);
            tuplet.Notes.push(subnotelist);
            //If our placement hasn't been from XML, check all the notes in the tuplet
            //Search for the first non-rest and use it's stem direction
            if (!tuplet.PlacementFromXml) {
              let foundNonRest: boolean = false;
              for (const subList of tuplet.Notes) {
                for (const note of subList) {
                  if (!note.isRest()) {
                    if(note.StemDirectionXml === StemDirectionType.Down) {
                      tuplet.tupletLabelNumberPlacement = PlacementEnum.Below;
                    } else {
                      tuplet.tupletLabelNumberPlacement = PlacementEnum.Above;
                    }
                    foundNonRest = true;
                    break;
                  }
                }
                if (foundNonRest) {
                  break;
                }
              }
            }
            tuplet.Fractions.push(this.getTupletNoteDurationFromType(node));
            this.linkNoteToTuplet(this.currentNote, tuplet);
            if (Object.keys(this.tupletDict).length === 0) {
              this.openTupletNumber = 0;
            } else if (Object.keys(this.tupletDict).length > 1) {
              this.openTupletNumber--;
            }
            delete this.tupletDict[tupletnumber];
          }
        }
      }
    }
    // a note that (re)opens an inner tuplet is still part of any enclosing tuplet(s) that remain open: add it to them
    this.addCurrentNoteToOpenTuplets(node);
    return this.openTupletNumber;
  }

  private readShowNumberNoneGiven(tupletNode: IXmlElement): boolean {
    const showNumber: Attr = tupletNode.attribute("show-number");
    if (showNumber?.value) {
      if (showNumber.value === "none") {
        return true;
      }
    }
    return false;
  }

  /**
   * This method handles the time-modification IXmlElement for the Tuplet case (tupletNotes not at begin/end of Tuplet).
   * @param noteNode
   */
  private handleTimeModificationNode(noteNode: IXmlElement): void {
    const openTupletKeys: string[] = Object.keys(this.tupletDict);
    if (openTupletKeys.length > 0) {
      try {
        // The note has a time-modification but no explicit tuplet start/stop: it continues all currently-open
        // tuplets. For nested tuplets there can be more than one (an inner tuplet inside an outer one).
        for (const key of openTupletKeys) {
          this.addCurrentNoteToTuplet(this.tupletDict[key], noteNode);
        }
        // NoteTuplet stays the innermost open tuplet (the others are reachable via NoteTuplets).
        if (this.tupletDict[this.openTupletNumber]) {
          this.currentNote.NoteTuplet = this.tupletDict[this.openTupletNumber];
        }
      } catch (ex) {
        const errorMsg: string = ITextTranslation.translateText(
          "ReaderErrorMessages/TupletNumberError", "Invalid tuplet number."
        );
        this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
        throw ex;
      }

    } else if (this.currentVoiceEntry.Notes.length > 0) {
      // a chord's note after the tuplet's stop note: in the tuplet of the chord's first note. In a part of the chord on another
      //   staff (continueChordInStaffEntry()), the voice entry's first note is the part's own, without the tuplet.
      const tuplet: Tuplet = this.chordPartTuplet ?? this.currentVoiceEntry.Notes[0].NoteTuplet;
      if (tuplet) {
        const notes: Note[] = CollectionUtil.last(tuplet.Notes);
        notes.push(this.currentNote);
        this.linkNoteToTuplet(this.currentNote, tuplet);
      }
    }
  }

  /** Record that the given note is part of the tuplet. Sets NoteTuplet (the innermost/primary tuplet) and adds
   *  the tuplet to the note's NoteTuplets list (which holds all tuplets a note belongs to, for nested tuplets). */
  private linkNoteToTuplet(note: Note, tuplet: Tuplet): void {
    note.NoteTuplet = tuplet;
    if (note.NoteTuplets.indexOf(tuplet) < 0) {
      note.NoteTuplets.push(tuplet);
    }
  }

  /** Add the current note to the given tuplet's note list (reusing the last sub-list for chords at the same
   *  timestamp, otherwise starting a new one) and add the tuplet to the note's NoteTuplets, without changing
   *  NoteTuplet. Used to add a note to enclosing/continuing tuplets when nesting. */
  private addCurrentNoteToTuplet(tuplet: Tuplet, noteNode: IXmlElement): void {
    const lastNoteList: Note[] = CollectionUtil.last(tuplet.Notes);
    let noteList: Note[];
    if (lastNoteList && lastNoteList[0]?.ParentVoiceEntry.Timestamp.Equals(this.currentVoiceEntry.Timestamp)) {
      noteList = lastNoteList; // same timestamp -> chord, reuse the sub-list
    } else {
      noteList = [];
      tuplet.Notes.push(noteList);
      tuplet.Fractions.push(this.getTupletNoteDurationFromType(noteNode));
    }
    if (noteList.indexOf(this.currentNote) < 0) {
      noteList.push(this.currentNote);
    }
    if (this.currentNote.NoteTuplets.indexOf(tuplet) < 0) {
      this.currentNote.NoteTuplets.push(tuplet);
    }
  }

  /** Add the current note to every still-open tuplet it isn't part of yet. For nested tuplets this adds a note
   *  to the enclosing (outer) tuplet(s) that are still open while it also starts/continues an inner tuplet. */
  private addCurrentNoteToOpenTuplets(noteNode: IXmlElement): void {
    for (const key of Object.keys(this.tupletDict)) {
      const openTuplet: Tuplet = this.tupletDict[key];
      if (openTuplet && this.currentNote.NoteTuplets.indexOf(openTuplet) < 0) {
        this.addCurrentNoteToTuplet(openTuplet, noteNode);
      }
    }
  }

  /** Read an explicit tuplet display number from <tuplet-actual><tuplet-number> if given (used for nested tuplets,
   *  where the cumulative time-modification actual-notes - e.g. 9 - differs from the number to show - e.g. 3). */
  private readTupletActualNumber(tupletNode: IXmlElement): number {
    const tupletActual: IXmlElement = tupletNode.element("tuplet-actual");
    if (tupletActual) {
      const tupletNumberElement: IXmlElement = tupletActual.element("tuplet-number");
      if (tupletNumberElement) {
        const parsed: number = parseInt(tupletNumberElement.value, 10);
        if (!isNaN(parsed)) {
          return parsed;
        }
      }
    }
    return 0;
  }

  private addTie(tieNodeList: IXmlElement[], measureStartAbsoluteTimestamp: Fraction, maxTieNoteFraction: Fraction, tieType: TieTypes): void {
    if (tieNodeList) {
      if (tieNodeList.length === 1) {
        const tieNode: IXmlElement = tieNodeList[0];
        if (tieNode !== undefined && tieNode.attributes()) {
          const tieDirection: PlacementEnum = this.getTieDirection(tieNode);

          const type: string = tieNode.attribute("type").value;
          try {
            if (type === "start") {
              const num: number = this.findCurrentNoteInTieDict(this.currentNote);
              if (num < 0) {
                delete this.openTieDict[num];
              }
              const newTieNumber: number = this.getNextAvailableNumberForTie();
              const tie: Tie = new Tie(this.currentNote, tieType);
              this.openTieDict[newTieNumber] = tie;
              tie.TieNumber = newTieNumber;
              tie.TieDirection = tieDirection;
              tie.TieDirectionXml = tieDirection;
            } else if (type === "stop") {
              const tieNumber: number = this.findCurrentNoteInTieDict(this.currentNote);
              const tie: Tie = this.openTieDict[tieNumber];
              if (tie) {
                tie.AddNote(this.currentNote);
                delete this.openTieDict[tieNumber];
              } else if (tieType === TieTypes.SIMPLE) {
                // no start note, e.g. at the start of a second ending, tied from the note before the first ending (#713)
                this.currentNote.TieStopWithoutStartDirection = tieDirection;
              }
            }
          } catch (err) {
            const errorMsg: string = ITextTranslation.translateText("ReaderErrorMessages/TieError", "Error while reading tie.");
            this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
          }

        }
      } else if (tieNodeList.length === 2) { // stop+start
        const tieNumber: number = this.findCurrentNoteInTieDict(this.currentNote);
        if (tieNumber >= 0) {
          const tie: Tie = this.openTieDict[tieNumber];
          tie.AddNote(this.currentNote);
          for (const tieNode of tieNodeList) {
            const type: string = tieNode.attribute("type").value;
            if (type === "start") {
              const placement: PlacementEnum = this.getTieDirection(tieNode);
              tie.NoteIndexToTieDirection[tie.Notes.length - 1] = placement;
            }
          }
        }
      }
    }
  }

  private getTieDirection(tieNode: IXmlElement): PlacementEnum {
    let tieDirection: PlacementEnum = PlacementEnum.NotYetDefined;
    // read tie direction/placement from XML
    const placementAttr: IXmlAttribute = tieNode.attribute("placement");
    if (placementAttr) {
      if (placementAttr.value === "above") {
        tieDirection = PlacementEnum.Above;
      } else if (placementAttr.value === "below") {
        tieDirection = PlacementEnum.Below;
      }
    }
    // tie direction can also be given like this:
    const orientationAttr: IXmlAttribute = tieNode.attribute("orientation");
    if (orientationAttr) {
      if (orientationAttr.value === "over") {
        tieDirection = PlacementEnum.Above;
      } else if (orientationAttr.value === "under") {
        tieDirection = PlacementEnum.Below;
      }
    }
    return tieDirection;
  }

  /**
   * Find the next free int (starting from 0) to use as key in TieDict.
   * @returns {number}
   */
  private getNextAvailableNumberForTie(): number {
    const keys: string[] = Object.keys(this.openTieDict);
    if (keys.length === 0) {
      return 1;
    }
    keys.sort((a, b) => (+a - +b)); // FIXME Andrea: test
    for (let i: number = 0; i < keys.length; i++) {
      if ("" + (i + 1) !== keys[i]) {
        return i + 1;
      }
    }
    return +(keys[keys.length - 1]) + 1;
  }

  /**
   * Search the tieDictionary for the corresponding candidateNote to the currentNote.
   * Prefer the existing spelling/string match, then fall back to sounding pitch for enharmonic ties.
   * @param candidateNote
   * @returns {number}
   */
  private findCurrentNoteInTieDict(candidateNote: Note): number {
    const openTieDict: { [_: number]: Tie } = this.openTieDict;
    for (const key in openTieDict) {
      if (openTieDict.hasOwnProperty(key)) {
        const tie: Tie = openTieDict[key];
        if (tie.StartNote === candidateNote) {
          continue; // A note cannot stop the tie it has just started.
        }
        const tieTabNote: TabNote = tie.Notes[0] as TabNote;
        const tieCandidateNote: TabNote = candidateNote as TabNote;
        if (tie.Pitch.FundamentalNote === candidateNote.Pitch.FundamentalNote && tie.Pitch.Octave === candidateNote.Pitch.Octave) {
          return parseInt(key, 10);
        } else if (tieTabNote.StringNumberTab !== undefined) {
          if (tieTabNote.StringNumberTab === tieCandidateNote.StringNumberTab) {
            return parseInt(key, 10);
          }
        }
      }
    }
    for (const key in openTieDict) {
      if (openTieDict.hasOwnProperty(key)) {
        const tie: Tie = openTieDict[key];
        if (tie.StartNote === candidateNote) {
          continue; // A note cannot stop the tie it has just started.
        }
        if (tie.Pitch.getHalfTone() === candidateNote.Pitch.getHalfTone()) {
          return parseInt(key, 10);
        }
      }
    }
    return -1;
  }

  /**
   * Calculate the normal duration of a [[Tuplet]] note.
   * @param xmlNode
   * @returns {any}
   */
  private getTupletNoteDurationFromType(xmlNode: IXmlElement): Fraction {
    if (xmlNode.element("type")) {
      const typeNode: IXmlElement = xmlNode.element("type");
      if (typeNode) {
        const type: string = typeNode.value;
        try {
          return NoteTypeHandler.getNoteDurationFromType(type);
        } catch (e) {
          const errorMsg: string = ITextTranslation.translateText("ReaderErrorMessages/NoteDurationError", "Invalid note duration.");
          this.musicSheet.SheetErrors.pushMeasureError(errorMsg);
          throw new MusicSheetReadingException("", e);
        }

      }
    }
    return undefined;
  }
}
