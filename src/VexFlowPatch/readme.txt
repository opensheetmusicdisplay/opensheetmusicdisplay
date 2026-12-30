VexFlowPatch
base vexflow version:
1.2.93

note: this patch will likely create errors when used with a different vexflow version, like 3.x
if using a different vexflow version, disable this prebuild patch script in package.json.

These files are custom patches for the currently installed vexflow version.
They are copied by the npm prebuildVexflow script to ../../node_modules/vexflow/src/ before a build,
and before npm test, test:watch, start and start:local, which use node_modules/vexflow/src without a build.
vitest.config.mjs also copies the changed files when Vitest starts, e.g. for npx vitest or an editor's Vitest extension.
Each .js has comments like "// VexFlowPatch: [explanation]" to indicate what was changed.
(a diff can be created from the base vexflow version)

All source files of vexflow 1.2.93 are here, also the ones without patches (unchanged originals, not listed below),
so that a build of any commit uses exactly that commit's vexflow sources: the prebuild copy only overwrites files,
and a file patched later would otherwise stay patched in node_modules when building an older commit.
When patching one of them, its diff then only shows the patch (the "// VexFlowPatch:" lines).
Left out: the fonts that vexflow 1.2.93 doesn't import (fonts/gonville*.js, custom_glyphs.js, microtonal.js).

accidental.js (custom addition):
format(): don't count the width of notehead parentheses twice

articulation.js (custom addition):
respect modifier.y_shift (y_shift affects y position of rendering)
breath mark support
keep a breath mark at the time of its note: not moved with the note's x_shift (which getModifierStartXY() adds, see stavenote.js)
count the text line of an articulation also from the bases of the articulations on its side of the other voices' notes at
  its time (getTextLineBaseY(), with the move out of the staff), so that the articulations of two voices don't overlap
getExtent(): the box of the articulation as draw() renders it (its y now from getRenderY()), so that OSMD's slurs can start
  and end beyond the articulations of their notes before drawing

beam.js (custom addition):
fix beam slopes changing on each re-render (render() call)
add flat_beams, flat_beam_offset, flat_beam_offset_per_beam render_option (fixed in vexflow 4)
able to add svg node id+class to beam (not yet in vexflow 4)
fix beam not covering last note's stem: fix end X position to use Stem.WIDTH instead of hardcoded 1 (#1593)

clef.js (merged vexflow 4):
open group to get SVG group+class for clef

dot.js, modifiercontext.js (custom addition):
format NoteheadParentheses before the dots and accidentals, and place the dots outside them

font/vexflow_font.js (merged vexflow 4):
add glyphs for whole and half rests with ledger lines (#1142)
  note that custom_glyphs.js is not used in the build, so it's unnecessary to modify it.

formatter.js:
comment out unnecessary error thrown, which prevents the fix to
  layouting improvements with whole measure rests and e.g. 12/8 rhythm in #1187.
  (custom addition, unnecessary in vexflow 4)
fix x set to NaN when totalTicks = 0 (bugfix for some tab scores, not sure if fixed in vexflow 4)

frethandfinger.js, stringnumber.js (custom addition):
format(): keep numbers beside a displaced head clear of it and of notehead parentheses
draw(): draw numbers right of a flagged second with notehead parentheses right of the flag

glyph.js (custom addition):
cache outline bounding boxes, glyph widths and scaled outline segments, and hand outlines to OSMD's geometric skyline context directly (performance, #1681, #1704, #1712, #1713, #1786)
start a glyph's path with its outline, without a lone move to the glyph's origin, which Firefox 132 counted in getBBox() (#1833)

gracenote.js (custom fix, vexflow 5 still draws the slash after the note's group):
draw the slash in the note's group (vf-stavenote) after its modifiers, in drawModifiers(), which StaveNote.draw() calls
  before it closes the group: drawn after it, the slash wasn't hidden with the note, e.g. by GraphicalNote.setVisible(false)

gracenotegroup.js (custom addition, needs check if necessary in vexflow 4):
check for gracenotegroup.spacing set, to allow e.g. spacing = 0 by default.
(with previous default 4, spacing is way too large unnecessarily, in most cases)

index.js (custom addition):
export NoteheadParentheses

keysignature.js (merged vexflow 4):
open group to get SVG group+class for key signature

multimeasurerest.js (custom fix, not yet merged):
Fix end_x ("right") position not adding padding / subtracting length for wide end measure barlines like repeat barline (#1329)

notehead.js (custom addition):
add stem_up_y_shift and stem_down_y_shift to shift notehead (independent of stem length)

noteheadparentheses.js (new file, vexflow 4 has a Parenthesis modifier):
parentheses around noteheads (<notehead parentheses="yes">), one pair around marked chord notes next to each other
measure ledger lines at glyph_font_scale, matching StaveNote.drawLedgerLines(), including grace and cue notes

ornament.js (custom addition):
respect Modifier.Position.BELOW in draw() (placement="below" in MusicXML)
setUpperAccidental() and setLowerAccidental() also take a list of accidentals, drawn side by side (e.g. sharp-sharp)
count the text line of an ornament from the outermost of the notes at its time with ornaments or articulations on its side,
  i.e. of all voices in the staff, not only from its own note, so that the ornaments of two voices don't overlap
format(): an ornament's accidental marks take text lines too, so that the ornament stacked on it isn't drawn beside them
getExtent(): the box of the ornament with its accidental marks as draw() renders it (its position now from getRenderXY()), so
  that OSMD's slurs can keep clear of the ornaments of their start and end notes before drawing
draw(): draw the glyph and its accidental marks in a group, class vf-ornament (merged vexflow 4), which an ornament of one
  shape (a glyph without accidental marks) is merged into (see svgcontext.js)

pedalmarking.js (custom addition):
Add rendering options for pedals that break across systems.
draw(): draw the marks and brackets in a group, class vf-pedalmarking (custom addition), which a pedal marking of one shape
  is merged into and one without shapes doesn't get (see svgcontext.js)
drawText(): draw the * of a pedal released and pressed again at its last note (ChangeEnd) left of the Ped. sign there,
  render_options.change_release_margin away from it (getChangeReleaseXShift(), custom addition)
drawBracketed(): where the next pedal marking draws its Ped. sign at the last note (ChangeEndBeforeSign), end the line with
  its hook render_options.change_release_margin left of that sign instead of the change notch (custom addition)
drawBracketed(): an open end (a pedal going on in the next system) goes on to the end of the stave (end_x), not only to
  the end of its last note (custom addition)
drawBracketed(), drawText(): for a pedal going on from the system before (ContinuationSign), draw (Ped.), the Ped. sign in
  the parentheses of cautionary accidentals, at the stave's note start, the line after it (drawContinuationSign(),
  getContinuationSignWidth(), custom addition)

renderer.js (vexflow4: need to check if possible):
CanvasContext: getContext(): use willReadFrequently option for marginal performance potential,
and for preventing chrome warning (#1242)

stave.js (merged/fixed vexflow 4):
prevent a bug where a modifier width is NaN, leading to a VexFlow error (fixed vexflow 4)
stave.setSection(section, y, xOffset = 0, fontSize = 12):
add xOffset, fontSize arguments (see stavesection.js) (merged vexflow 4.x)
draw(): draw the lines in a group of their own, class vf-stave (merged vexflow 4), which has their style
  (e.g. stroke="#000000"), so that its stroke colors them (custom addition, see svgcontext.js)

stavebarline.js (custom addition):
support double_heavy barline (heavy-heavy in MusicXML)
change padding for end barlines for multimeasurerest element (#1329)
draw(): draw the barline in a group, class vf-stavebarline (merged vexflow 4), which a barline of one shape is merged into
  and a barline without shapes doesn't get (see svgcontext.js)
renderInitialLine false: a begin repeat barline without the line at the stave's start (custom addition, for OSMD's repeat
  at the start of a one-staff system, which replaced the barline's draw() before)

staveconnector.js (custom fix):
BRACKET: apply x_shift like BRACE (setXShift() was ignored for a bracket), so that a nested group's bracket can stand
  a column further left (OSMD's VexFlowInstrumentBracket.Column)
add DOUBLE_HEAVY_RIGHT (9): the two heavy lines of a heavy-heavy barline joining the staves, at the x of the staves'
  Barline.type.DOUBLE_HEAVY end barlines (see stavebarline.js, VexFlowConverter.line())

stavenote.js (custom addition):
Fix stem/flag formatting. Instead of shifting notes by default, update the stem/flag rendering to render different voices aligned.
  Only offset if a note is the same voice, same note.
  (not yet in vexflow 4, PR 1263 open)
Fix most common cases of crossing voices: when a stem-down note is above a stem-up note. (#1623)
able to add svg node id+class to stem (merged vexflow 4.x)
Save and restore noteheads (e.g. slash noteheads) in reset()
open group for ledger lines (SVG)
preFormat() and getBoundingBox(): add paddingRight variable to allow for custom right padding (e.g. for long lyrics below note)
allow notehead y_shift without shifting stem (stem_up_y_shift)
don't stagger the head of a hidden unison note (note.hiddenUnisonBaseHead, set by OSMD) beside the visible head it shares (mergeableUnison)
getModifierStartXY(): add the note's x_shift for the positions ABOVE and BELOW too (articulations, ornaments), like for RIGHT,
  so that the marks of a note moved aside from another voice's note (or of a whole-measure rest) are drawn at the note
drawLedgerLines(): size the ledger lines by the note's glyph_font_scale, so that they fit the smaller heads of grace and cue notes
align each flag's left edge with the stem, tuck its tip into the flag according to stem width and start the stem
  at the widest point of standard tilted black and half-note heads, without changing layout or beam ends (#1593)
  On grace and cue notes cap the inset so the stem stays inside the first flag lobe.
getBoundingBox(): include notehead parentheses (see noteheadparentheses.js)
getTieRightX(), getTieLeftX(): start and end a tie, a grace note's slur and a tuplet bracket outside the note's notehead parentheses

staverepetition.js (fixed vexflow 4):
add TO_CODA enum to type() and draw()
fix x-positioning for TO_CODA and DS_AL_CODA in drawSymbolText()
fix y-shift
don't change x_shift in drawSymbolText(): every further draw of the stave moved the end texts (e.g. D.C.), alternating
draw(): draw the text and the coda or segno glyph in a group, class vf-repetition (custom addition), which a repetition of
  one shape is merged into and one without shapes doesn't get (see svgcontext.js)

stavesection.js (half-fixed vexflow 4.x, collision, box not removable):
stavesection.draw():
adjust rectangle positioning, make height depend on font size (the measured text height differs per platform, and canvas has none)
fix rehearsal marks not rendered with canvas backend in browser
draw the box and the text in a group, class vf-stavesection (custom addition)

stavetempo.js (custom addition):
open a context group for vf-stavetempo, and one for its subgroup vf-bpm (for just the "= 150" text node)
add drawNoteEquation() and drawNoteGroup() for complex metronome marks (note equations like swing: 8th+8th = quarter+8th under triplet bracket)
keep the leading space of the vf-bpm text in SVG (xml:space="preserve"), so that SVG shows "= 150" as far from the note as canvas
measure the "=" and the tuplet numbers of note equations by their text advance, as the layout does (canvas measureText())

stavetie.js (merged vexflow 4.x):
context opens group for stavetie, can get stavetie SVG element via getAttribute("el")
name the group after the note the tie starts at ("<id>-tie"), set with setStartNoteId(), by default the first note:
  the part of a tie continued in the next system has no first note, and was named "vf-undefined-tie" (custom addition)
renderText(): set the font before measuring the text (e.g. H, P, sl. of tab ties and slides) to center it, instead of
  measuring it in the context's current font (custom fix, vexflow 5 still measures first)

stavevolta.js (merged Vexflow 3.x):
Fix the length of voltas for first measures in a system
(whose lengths were wrongly extended by the width of the clef, key signature, etc. (beginInstructions) in Vexflow 1.2.93)
draw(): draw the hooks, the number and the line in a group, class vf-volta (custom addition), which a volta of one shape
  (the line of a middle measure) is merged into (see svgcontext.js)

stem.js (fixed vexflow 4 (or earlier)):
able to give an id+class to the stem node in SVG
draw(): inset the stem ends and keep the inner part of a wide stem clear of a half note's opening (#1593, custom addition)

stemmablenote.js (custom addition, see stavenote.js):
Add manual flag rendering variable so we can choose not to render flags if notes are sharing a stem.

strokes.js (custom fix):
format(): make room for a displaced notehead of any key of the chord, not only of the stroke's key (OSMD: the lowest),
  and don't add it again when accidentals made room for it already (OSMD #794)

svgcontext.js (custom addition, probably not necessary for vexflow 4):
able to add extra attributes (like svg node id) to a stroke (e.g. stem)
fix rect() always using black color, ignoring attributes.stroke (ctx strokeStlye) -> fix defaultColorMusic ignored
measureText(text, true) returns the text advance (getComputedTextLength()) as the width, like canvas measureText(), instead of the bounding box
setRawFont(): use the whole family after the size (e.g. "Times New Roman" in "10pt Times New Roman"), not only its first word
openGroup(cls, id, { strokeStyle: true }): the group gets the style of the lines drawn into it (e.g. fill="none" stroke="#000000"),
  which they inherit and leave out, like the SVG defaults that the root svg sets (see stave.js)

tables.js (custom addition):
add inverted triangle notehead ('TI')
use scale parameter for x tabnote, offer alternative x note glyph option

tabnote.js (merged Vexflow 3.x):
Add a context group for each tabnote, so that it can be found in the SVG DOM ("vf-tabnote")
use scale parameter for x tabnote, offer alternative x note glyph option

tabslide.js (custom fix, vexflow 5 has no font of its own for the slide text anymore):
set the font of the slide text "sl." with the key family instead of font, so it's drawn in Times (bold italic),
  instead of in the browser's fallback font for the family "undefined"

textbracket.js (custom fix):
make sure text bracket doesn't go backwards+overlap (e.g. short octave bracket)
draw(): draw the text, the superscript and the bracket in a group, class vf-textbracket (custom addition)

tickcontext.js (custom fix):
preFormat(): add the x_shift of a note moved right (e.g. staggered beside another voice's note by StaveNote.format()) to
  the context's extraRightPx, so that the spacing makes room for it: the next note doesn't run into it, and a tie from it
  keeps its length

timesignature.js (fixed vexflow 4):
open group to get SVG group+class for key signature

tremolo.js (fixed vexflow 4):
Add extra_stroke_scale, y_spacing_scale
add the note's x_shift, so that the strokes cross the stem of a note moved aside from another voice's note (custom fix)

tuplet.js (vexflow 4: need to check if this option available):
Add option tuplet.RenderTupletNumber
draw(): draw the bracket and the number in a group, class vf-tuplet (merged vexflow 5), which a tuplet of one shape is
  merged into and a tuplet without shapes doesn't get (see svgcontext.js)

vexflow_font.js: (custom fix):
downstem flag glyph (v9a): rotate and shift the flag so that it suits the stem better, as 1px steps don't align here)
  to shift and rotate glyphs, use src/VexFlowPatch/tools/shift_glyph.py and rorate_glyph.py

vibratobracket.js: (custom option):
add option vibratobracket.toEndOfStopStave: Render to the end of the stop note, instead of before it
add option vibratobracket.stopBeforeNote: Render up to this note, in front of its modifiers, e.g. to the note after the stop note
render to the end of the stop note without the width left of it (modifiers like accidentals and grace notes, displaced note heads)
draw(): draw the wavy line in a group, class vf-vibratobracket (custom addition), which it is merged into (see svgcontext.js)

Currently, we are using a heavily improved and customized version of Vexflow 1.2.93,
because of some formatter advantages compared to Vexflow 3.x versions, see this issue:
https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/issues/915

Because of that, we need to patch in a few fixes that came after 1.2.93, as well as making custom additions for our needs.

For vexflow 4 state of these changes, also see PR 1139 (vexflow 4 -> develop):
https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/pull/1139
