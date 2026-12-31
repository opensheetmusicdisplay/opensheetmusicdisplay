//import Blob from "cross-blob"; // unnecessary in Node v18+
import ChildProcess from "child_process";
import FS from "fs";
import jsdom from "jsdom";
import Path from "path";
import { fileURLToPath, pathToFileURL } from "url";
// OSMD is imported from osmdBuildDir in init(), once window is simulated (see findBuildFile())
// for debugging, use opensheetmusicdisplay.min.js, created by npm run build:webpack-dev
/*
  Render each OSMD sample, grab the generated images, and
  dump them into a local directory as PNG or SVG files.

  inspired by Vexflow's generate_png_images and vexflow-tests.js

  This can be used to generate PNGs or SVGs from OSMD without a browser.
  It's also used with the visual regression test system (using PNGs) in
  `tools/visual_regression.sh`
  (see package.json, used with npm run generate:blessed and generate:current, then test:visual).
  It renders with the build in osmdBuildDir (its opensheetmusicdisplay.min.js), so one checkout can render the builds
  of several commits, each in its own folder (see findBuildFile()).
  It also writes source_commit.txt into the image directory, with the git branch and commit the images were
  generated from, so that you can tell which state e.g. visual_regression/blessed shows (see writeSourceCommitFile()),
  and warns if the build is older than the files in src/, as the images may then not show that commit (checkBuildAge()).

  Each page is saved as <sample filename>_<page number>.png or .svg, e.g. ActorPreludeSample.xml_1.png.
  A PNG page taller than the canvas size limit of 32767 px (e.g. ActorPreludeSample in the endless page format)
  continues in further images of at most 32767 px each, <sample filename>_<page number>_tile2.png, _tile3.png etc.,
  see saveCutOffPageTiles().

  Note: this script needs to "fake" quite a few browser elements, like window, document,
  and a Canvas HTMLElement (for PNG) or the DOM (for SVG)   ,
  which otherwise are missing in pure nodejs, causing errors in OSMD.
  For PNG it needs the @napi-rs/canvas package installed (jsdom's canvas backend since jsdom 31; before, the canvas
  package).
  There are also some hacks needed to set the container size (offsetWidth) correctly.

  Otherwise you'd need to run a headless browser, which is way slower,
  see the semi-obsolete generateDiffImagesPuppeteerLocalhost.js
*/

/**
 * Finds the OSMD build to render with: opensheetmusicdisplay.min.js in the folder osmdBuildDir, relative to the current
 * folder, e.g. "./build" or "C:/builds/develop". For the older form relative to this script's folder (e.g. "../../build",
 * which package.json's scripts pass), it falls back to that if the folder relative to the current one has no build.
 * Exits if neither has one.
 * @param {string} directory The osmdBuildDir argument.
 * @returns {string} The absolute path of the build's opensheetmusicdisplay.min.js.
 */
function findBuildFile (directory) {
    const candidates = [
        Path.resolve(directory, "opensheetmusicdisplay.min.js"),
        Path.resolve(Path.dirname(fileURLToPath(import.meta.url)), directory, "opensheetmusicdisplay.min.js"),
    ];
    const file = candidates.find((candidate) => FS.existsSync(candidate));
    if (!file) {
        console.log(`Error: no OSMD build in osmdBuildDir ${directory}: none of ${candidates.join(", ")} exists ` +
            "(build first, e.g. npm run build). Exiting.");
        process.exit(1);
    }
    return file;
}

function sleep (ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

// global variables
//   (without these being global, we'd have to pass many of these values to the generateSampleImage function)
let [osmdBuildDir, sampleDir, imageDir, imageFormat, pageWidth, pageHeight, filterRegex, mode, debugSleepTimeString, skyBottomLinePreference] = process.argv.slice(2, 12);
imageFormat = imageFormat?.toLowerCase();
if (!osmdBuildDir || !sampleDir || !imageDir || (imageFormat !== "png" && imageFormat !== "svg")) {
    console.log("usage: " +
        "node test/Util/generateImages_browserless.mjs osmdBuildDir sampleDirectory imageDirectory svg|png [width|0] [height|0] [filterRegex|all|allSmall] [--debug|--osmdtesting] [debugSleepTime] [--batch]");
    console.log("  (use pageWidth and pageHeight 0 to not divide the rendering into pages (endless page))");
    console.log('  (use "all" to skip filterRegex parameter. "allSmall" with --osmdtesting additionally skips the two biggest OSMD samples,' +
        ' ActorPreludeSample and CharlesGounod_Meditation (a few seconds each), e.g. for quick runs on slow machines)');
    console.log("example: node test/Util/generateImages_browserless.mjs ./build ./test/data/ ./export png");
    console.log("Error: need osmdBuildDir, sampleDir, imageDir and svg|png arguments. Exiting.");
    process.exit(1);
}
// the opensheetmusicdisplay.min.js in osmdBuildDir, which renders the images
const buildFile = findBuildFile(osmdBuildDir);
// the folder the build folder is in, e.g. the root folder of an OSMD checkout with its build in build/: its src/ is
//   compared with the build's age (checkBuildAge()), and source_commit.txt names its git state (writeSourceCommitFile())
const checkoutDirectory = Path.dirname(Path.dirname(buildFile));
const useWhiteTabNumberBackground = true;
// use white instead of transparent background for tab numbers for PNG export.
//   can fix black rectangles displayed, depending on your image viewer / program.
//   though this is unnecessary if your image viewer displays transparent as white

let pageFormat;

if (!mode) {
    mode = "";
}

let OSMD; // imported from buildFile in init(), once window is simulated

async function init () {
    debug("init");

    const osmdTestMode = mode.includes("osmdtesting"); // can also be --debugosmdtesting
    const osmdTestSingleMode = mode.includes("osmdtestingsingle");
    const DEBUG = mode.startsWith("--debug");
    // const debugSleepTime = Number.parseInt(process.env.GENERATE_DEBUG_SLEEP_TIME) || 0; // 5000 works for me [sschmidTU]
    if (DEBUG) {
        // debug(' (note that --debug slows down the script by about 0.3s per file, through logging)')
        const debugSleepTimeMs = Number.parseInt(debugSleepTimeString, 10);
        if (debugSleepTimeMs > 0) {
            debug("debug sleep time: " + debugSleepTimeString);
            await sleep(Number.parseInt(debugSleepTimeMs, 10));
            // [VSCode] apparently this is necessary for the debugger to attach itself in time before the program closes.
            // sometimes this is not enough, so you may have to try multiple times or increase the sleep timer. Unfortunately debugging nodejs isn't easy.
        }
    }
    debug("sampleDir: " + sampleDir, DEBUG);
    debug("imageDir: " + imageDir, DEBUG);
    debug("imageFormat: " + imageFormat, DEBUG);

    pageFormat = "Endless";
    pageWidth = Number.parseInt(pageWidth, 10);
    pageHeight = Number.parseInt(pageHeight, 10);
    const endlessPage = !(pageHeight > 0 && pageWidth > 0);
    if (!endlessPage) {
        pageFormat = `${pageWidth}x${pageHeight}`;
    }

    // ---- hacks to fake Browser elements OSMD and Vexflow need, like window, document, and a canvas HTMLElement ----
    const dom = new jsdom.JSDOM("<!DOCTYPE html></html>");
    // window = dom.window;
    // document = dom.window.document;

    global.window = dom.window;
    global.document = window.document;
    //window.console = console; // probably does nothing
    global.HTMLElement = window.HTMLElement;
    global.HTMLAnchorElement = window.HTMLAnchorElement;
    global.XMLHttpRequest = window.XMLHttpRequest;
    global.DOMParser = window.DOMParser;
    global.Node = window.Node;
    if (imageFormat === "png") {
        global.Canvas = window.Canvas;
    }
    debug("OSMD build: " + buildFile, DEBUG);
    OSMD = (await import(pathToFileURL(buildFile).href)).default;

    // unnecessary in Node v18+:
    // fix Blob not found (to support external modules like is-blob)
    //global.Blob = Blob;

    const div = document.createElement("div");
    div.id = "browserlessDiv";
    document.body.appendChild(div);
    // const canvas = document.createElement('canvas')
    // div.canvas = document.createElement('canvas')

    const zoom = 1.0;
    // width of the div / PNG generated
    let width = pageWidth * zoom;
    // TODO sometimes the width is way too small for the score, may need to adjust zoom.
    if (endlessPage) {
        width = 1440;
    }
    let height = pageHeight;
    if (endlessPage) {
        height = 32767;
    }
    div.width = width;
    div.height = height;
    // div.offsetWidth = width; // doesn't work, offsetWidth is always 0 from this. see below
    // div.clientWidth = width;
    // div.clientHeight = height;
    // div.scrollHeight = height;
    // div.scrollWidth = width;
    div.setAttribute("width", width);
    div.setAttribute("height", height);
    div.setAttribute("offsetWidth", width);
    // debug('div.offsetWidth: ' + div.offsetWidth, DEBUG) // 0 here, set correctly later
    // debug('div.height: ' + div.height, DEBUG)

    // hack: set offsetWidth reliably
    Object.defineProperties(window.HTMLElement.prototype, {
        offsetLeft: {
            get: function () { return parseFloat(window.getComputedStyle(this).marginTop) || 0; }
        },
        offsetTop: {
            get: function () { return parseFloat(window.getComputedStyle(this).marginTop) || 0; }
        },
        offsetHeight: {
            get: function () { return height; }
        },
        offsetWidth: {
            get: function () { return width; }
        }
    });
    debug("div.offsetWidth: " + div.offsetWidth, DEBUG);
    debug("div.height: " + div.height, DEBUG);
    // ---- end browser hacks (hopefully) ----

    // load globally

    // Create the image directory if it doesn't exist.
    FS.mkdirSync(imageDir, { recursive: true });
    const buildAge = checkBuildAge();
    writeSourceCommitFile(imageDir, buildAge);
    if (buildAge.warning) {
        debug(`Warning: ${buildAge.warning}`);
    }

    const sampleDirFilenames = FS.readdirSync(sampleDir);
    let samplesToProcess = []; // samples we want to process/generate pngs of, excluding the filtered out files/filenames
    const fileEndingRegex = "^.*(([.]xml)|([.]musicxml)|([.]mxl))$";
    for (const sampleFilename of sampleDirFilenames) {
        if (osmdTestMode && filterRegex === "allSmall") {
            // The npm scripts use "all": these two samples take about 3 s (Gounod) and 5 s (Actor, 2 images) next to
            //   ~16 s for the other 333 images, and skipping them hid regressions in them from the visual regression
            //   tests (e.g. the 5x "Andante Simplice." in Gounod). "allSmall" is kept for quick runs on slow machines.
            if (sampleFilename.match("^(Actor)|(Gounod)")) { // TODO maybe filter by file size instead
                debug("filtering big file: " + sampleFilename, DEBUG);
                continue;
            }
        }
        if (sampleFilename.match(fileEndingRegex)) {
            // debug('found musicxml/mxl: ' + sampleFilename)
            samplesToProcess.push(sampleFilename);
        } else {
            debug("discarded file/directory: " + sampleFilename, DEBUG);
        }
    }

    // filter samples to process by regex if given
    if (filterRegex && filterRegex !== "" && filterRegex !== "all" && !(osmdTestMode && filterRegex === "allSmall")) {
        debug("filtering samples for regex: " + filterRegex, DEBUG);
        samplesToProcess = samplesToProcess.filter((filename) => filename.match(filterRegex) && filename.match(fileEndingRegex));
        debug(`found ${samplesToProcess.length} matches: `, DEBUG);
        for (let i = 0; i < samplesToProcess.length; i++) {
            debug(samplesToProcess[i], DEBUG);
        }
    }

    const backend = imageFormat === "png" ? "canvas" : "svg";
    const osmdInstance = new OSMD.OpenSheetMusicDisplay(div, {
        autoResize: false,
        backend: backend,
        pageBackgroundColor: "#FFFFFF",
        pageFormat: pageFormat
        // defaultFontFamily: 'Arial',
        // drawTitle: false
    });
    // for more options check OSMDOptions.ts

    // initialize transposing. necessary for using osmd.Sheet.Transpose and osmd.Sheet.Instruments[i].Transpose
    osmdInstance.TransposeCalculator = new OSMD.TransposeCalculator();

    // you can set finer-grained rendering/engraving settings in EngravingRules:
    // osmdInstance.EngravingRules.TitleTopDistance = 5.0 // 5.0 is default
    //   (unless in osmdTestingMode, these will be reset with drawingParameters default)
    // osmdInstance.EngravingRules.PageTopMargin = 5.0 // 5 is default
    // osmdInstance.EngravingRules.PageBottomMargin = 5.0 // 5 is default. <5 can cut off scores that extend in the last staffline
    // note that for now the png and canvas will still have the height given in the script argument,
    //   so even with a margin of 0 the image will be filled to the full height.
    // osmdInstance.EngravingRules.PageLeftMargin = 5.0 // 5 is default
    // osmdInstance.EngravingRules.PageRightMargin = 5.0 // 5 is default
    // osmdInstance.EngravingRules.MetronomeMarkXShift = -8; // -6 is default
    // osmdInstance.EngravingRules.DistanceBetweenVerticalSystemLines = 0.15; // 0.35 is default
    // for more options check EngravingRules.ts (though not all of these are meant and fully supported to be changed at will)

    if (useWhiteTabNumberBackground && backend === "png") {
        osmdInstance.EngravingRules.pageBackgroundColor = "#FFFFFF";
        // fix for tab number having black background depending on image viewer
        //   otherwise, the rectangle is transparent, which can be displayed as black in certain programs
    }
    if (DEBUG) {
        osmdInstance.setLogLevel("debug");
        // debug(`osmd PageFormat: ${osmdInstance.EngravingRules.PageFormat.width}x${osmdInstance.EngravingRules.PageFormat.height}`)
        debug(`osmd PageFormat idString: ${osmdInstance.EngravingRules.PageFormat.idString}`);
        debug("PageHeight: " + osmdInstance.EngravingRules.PageHeight);
    } else {
        osmdInstance.setLogLevel("info"); // doesn't seem to work, log.debug still logs
    }

    debug("[OSMD.generateImages] starting loop over samples, saving images to " + imageDir, DEBUG);
    for (let i = 0; i < samplesToProcess.length; i++) {
        const sampleFilename = samplesToProcess[i];
        debug("sampleFilename: " + sampleFilename, DEBUG);

        await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {}, DEBUG);

        if (osmdTestMode) {
            if (!osmdTestSingleMode && sampleFilename.startsWith("Beethoven") && sampleFilename.includes("Geliebte")) {
                // generate one more testing image with skyline and bottomline. (startsWith 'Beethoven' don't catch the function test)
                await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {
                    skyBottomLine: true, fileNameAddition: "skyBottomLine"}, DEBUG);
                // generate one more testing image with GraphicalNote positions
                await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {
                    drawBoundingBoxString: "VexFlowGraphicalNote", fileNameAddition: "bboxVexFlowGraphicalNote_"}, DEBUG);
            } else if (sampleFilename.startsWith("test_tab_x-alignment_triplet_plus_bracket_below_above")) {
                // generate one more testing image in dark mode
                await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {
                    darkMode: true, fileNameAddition: "darkmode_"}, DEBUG);
            } else if (sampleFilename.startsWith("JohannSebastianBach_PraeludiumInCDur") ||
                sampleFilename.startsWith("test_hidden_staff_")) { // test_hidden_staff_clef_key_time, test_hidden_staff_dynamics
                // generate two more testing images, left hand only and right hand only
                await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {
                    staffVisibility: { 0: true, 1: false}, fileNameAddition: "right_hand_only_"}, DEBUG);
                await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {
                    staffVisibility: { 0: false, 1: true}, fileNameAddition: "left_hand_only_"}, DEBUG);
            } else if (sampleFilename.startsWith("OSMD_function_test_invisible_notes")) {
                // generate one more testing image with the hidden notes drawn (light gray, see EngravingRules.RenderHiddenNotes)
                await generateSampleImage(sampleFilename, sampleDir, osmdInstance, osmdTestMode, {
                    drawHiddenNotes: true, fileNameAddition: "drawHiddenNotes_"}, DEBUG);
            }
        }
    }

    if (buildAge.warning) {
        debug(`Warning: ${buildAge.warning}`); // again, as the log of the samples may have scrolled it out of view
    }
    debug("done, exiting.");
}

/**
 * Decode a MusicXML file buffer to a string, detecting a byte order mark (BOM).
 * Some music programs (e.g. Finale, Sibelius) export MusicXML as UTF-16, which a plain
 * buffer.toString() would garble, because it defaults to UTF-8. Decode according to the BOM
 * and strip it, so the returned string starts cleanly with "<?xml". Falls back to UTF-8.
 * @param {Buffer} buffer Raw bytes of a MusicXML file, as returned by FS.readFileSync.
 * @returns {string} The decoded XML string, with any BOM removed.
 */
function decodeXmlBuffer (buffer) {
    if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
        return buffer.toString("utf16le", 2); // UTF-16 little endian (common, e.g. Finale/Sibelius exports)
    }
    if (buffer.length >= 2 && buffer[0] === 0xFE && buffer[1] === 0xFF) {
        // UTF-16 big endian: Node has no utf16be decoder, so swap the byte pairs and read as little endian
        const swapped = buffer.length % 2 === 0 ? Buffer.from(buffer).swap16() : Buffer.from(buffer);
        return swapped.toString("utf16le", 2);
    }
    if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
        return buffer.toString("utf8", 3); // UTF-8 with BOM
    }
    return buffer.toString(); // default UTF-8 (no BOM)
}

/**
 * Checks whether the build the images are rendered with (buildFile) is older than a file in the src/ folder next to
 * its build folder (in checkoutDirectory), e.g. after switching branches, pulling or editing files without building,
 * or after a failed build. The images then show the code of the last build, which may not be the commit that
 * source_commit.txt names.
 * @returns {{ built?: Date, warning?: string }} When the build was made, and a warning if it's older than a file in src/.
 */
function checkBuildAge () {
    const result = {};
    try {
        const build = FS.statSync(buildFile);
        result.built = build.mtime;
        let newerFiles = 0;
        let newestFile;
        const checkFolder = (folder) => {
            for (const entry of FS.readdirSync(folder, { withFileTypes: true })) {
                const path = Path.join(folder, entry.name);
                if (entry.isDirectory()) {
                    checkFolder(path);
                    continue;
                }
                const file = FS.statSync(path);
                if (file.mtimeMs > build.mtimeMs) {
                    newerFiles++;
                    if (!newestFile || file.mtimeMs > newestFile.mtimeMs) {
                        newestFile = { path, mtimeMs: file.mtimeMs };
                    }
                }
            }
        };
        checkFolder(Path.join(checkoutDirectory, "src"));
        if (newerFiles > 0) {
            const example = Path.relative(checkoutDirectory, newestFile.path).replaceAll(Path.sep, "/");
            result.warning = `the build is older than ${newerFiles} file(s) in src/, e.g. ${example}: ` +
                "the images may not show this commit (build first, e.g. npm run build)";
        }
    } catch {
        // e.g. no src folder next to the build: nothing to compare with
    }
    return result;
}

/**
 * Formats a date as local time, e.g. "2026-10-07 14:03:12".
 * @param {Date} date The date.
 * @returns {string} The formatted date.
 */
function formatLocalTime (date) {
    const twoDigits = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())} ` +
        `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}:${twoDigits(date.getSeconds())}`;
}

/**
 * Writes source_commit.txt into the image directory: the build that renders the images (buildFile), the git branch and
 * commit of the OSMD checkout it's the build of (checkoutDirectory), the files with uncommitted changes, and when the
 * build was made, with a warning if it's older than a file in src/. So you can tell which state an image folder shows
 * after generating images on several branches or renaming the folders, and visualRegression.mjs lists the states of
 * blessed/ and current/ it compared.
 * @param {string} directory The image directory.
 * @param {{ built?: Date, warning?: string }} buildAge The age of the build, from checkBuildAge().
 */
function writeSourceCommitFile (directory, buildAge) {
    // git runs in the checkout's root folder, like in a terminal at the root, where e.g. safe.directory "." lets git
    //   use a checkout on a drive without file owners ("dubious ownership")
    const git = (...args) => ChildProcess.execFileSync("git", args, {
        cwd: checkoutDirectory, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    let lines;
    let summary;
    try {
        // only a checkout's own build/ describes the checkout: for a build copied to another folder, git would describe
        //   whichever repository that folder is in, if any
        const topLevel = git("rev-parse", "--show-toplevel");
        if (Path.relative(Path.resolve(topLevel), checkoutDirectory) !== "") {
            throw new Error(`the build folder isn't in the root folder of a git checkout (${checkoutDirectory} isn't)`);
        }
        let branch = git("rev-parse", "--abbrev-ref", "HEAD");
        if (branch === "HEAD") {
            // detached HEAD, e.g. a checked out tag or commit: described by the latest tag, e.g. "2.2.0-55-g52b16c29"
            branch = `detached HEAD (${git("describe", "--tags", "--always")})`;
        }
        const commit = git("rev-parse", "HEAD");
        // tracked files only, as untracked ones are mostly unrelated (e.g. notes, test output)
        const changedFiles = git("diff", "HEAD", "--name-only", "-z").split("\0").filter((file) => file !== "");
        lines = [
            `branch: ${branch}`,
            `commit: ${commit}`,
            `subject: ${git("log", "-1", "--format=%s")}`,
            `uncommitted changes: ${changedFiles.length > 0 ? `${changedFiles.length} file(s)` : "none"}`,
            ...changedFiles.map((file) => `  ${file}`),
        ];
        summary = `${branch} ${commit.substring(0, 8)}${changedFiles.length > 0 ? " + uncommitted changes" : ""}`;
    } catch (error) {
        // e.g. not a git checkout, git isn't installed, or git doesn't trust the checkout ("dubious ownership")
        const reason = (error.stderr?.trim() || error.message).split("\n")[0];
        lines = [`branch: unknown (${reason})`];
        summary = `an unknown branch and commit (${reason})`;
    }
    lines.push(`build: ${buildFile}`);
    if (buildAge.built) {
        lines.push(`built: ${formatLocalTime(buildAge.built)}`);
    }
    if (buildAge.warning) {
        lines.push(`warning: ${buildAge.warning}`);
    }
    lines.push(`generated: ${formatLocalTime(new Date())}`);
    lines.push(`arguments: ${process.argv.slice(2).join(" ")}`);
    const file = Path.join(directory, "source_commit.txt");
    FS.writeFileSync(file, lines.join("\n") + "\n");
    debug(`generating images of ${summary} (see ${file})`);
}

// let maxRss = 0, maxRssFilename = '' // to log memory usage (debug)
async function generateSampleImage (sampleFilename, directory, osmdInstance, osmdTestMode,
    options = {}, DEBUG = false) {

    const samplePath = directory + "/" + sampleFilename;
    let loadParameter = FS.readFileSync(samplePath);

    if (sampleFilename.endsWith(".mxl")) {
        loadParameter = await OSMD.MXLHelper.MXLtoXMLstring(loadParameter);
    } else {
        loadParameter = decodeXmlBuffer(loadParameter);
    }
    // debug('loadParameter: ' + loadParameter)
    // debug('typeof loadParameter: ' + typeof loadParameter)

    if (osmdTestMode) {
        options = setOsmdTestOptionsBeforeLoad(sampleFilename, options, osmdInstance); // the method may modify the options object
    }

    try {
        debug("loading sample " + sampleFilename, DEBUG);
        await osmdInstance.load(loadParameter, sampleFilename); // if using load.then() without await, memory will not be freed up between renders
        if (osmdTestMode) {
            options = setOsmdTestOptionsAfterLoad(sampleFilename, options, osmdInstance); // the method may modify the options object
        }
    } catch (ex) {
        debug("couldn't load sample " + sampleFilename + ", skipping. Error: \n" + ex);
        return;
    }
    debug("xml loaded", DEBUG);
    // for a further image of a page taller than the canvas size limit, the page's canvas shows the page's next rows
    const stopShowingCanvasTile = options.canvasTile ? showCanvasTile(osmdInstance, options.canvasTile) : undefined;
    try {
        renderOsmdTestSample(sampleFilename, osmdInstance, osmdTestMode);
        const isTestTransposingAccidentals = sampleFilename.includes("test_transposing_accidentals_1383");
        const isTestTransposingCsharpMajorToCAndBack = sampleFilename.includes("test_transposing_csharp_major_to_c_and_back_to_csharp");

        if (isTestTransposingAccidentals) {
            // transpose back and forth to make sure that doesn't change accidentals (see #1383)
            osmdInstance.Sheet.Transpose = 1;
            osmdInstance.updateGraphic();
            osmdInstance.render();

            osmdInstance.Sheet.Transpose = 0;
            osmdInstance.updateGraphic();
            osmdInstance.render();
        }
        if (isTestTransposingCsharpMajorToCAndBack) {
            osmdInstance.Sheet.Transpose = -1;
            osmdInstance.updateGraphic();
            osmdInstance.render();

            osmdInstance.Sheet.Transpose = 0;
            osmdInstance.updateGraphic();
            osmdInstance.render();
        }
        // there were reports that await could help here, but render isn't a synchronous function, and it seems to work. see #932
    } catch (ex) {
        debug("renderError: " + ex);
    }
    stopShowingCanvasTile?.();
    debug("rendered", DEBUG);

    const markupStrings = []; // svg
    const dataUrls = []; // png
    let canvasImage;

    for (let pageNumber = 1; pageNumber < Number.POSITIVE_INFINITY; pageNumber++) {
        if (imageFormat === "png") {
            canvasImage = document.getElementById("osmdCanvasVexFlowBackendCanvas" + pageNumber);
            if (!canvasImage) {
                break;
            }
            if (!canvasImage.toDataURL) {
                debug(`error: could not get canvas image for page ${pageNumber} for file: ${sampleFilename}`);
                break;
            }
            dataUrls.push(canvasImage.toDataURL());
        } else if (imageFormat === "svg") {
            const svgElement = document.getElementById("osmdSvgPage" + pageNumber);
            if (!svgElement) {
                break;
            }
            // The important xmlns attribute is not serialized unless we set it here
            svgElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
            markupStrings.push(svgElement.outerHTML);
        }
    }

    for (let pageIndex = 0; pageIndex < Math.max(dataUrls.length, markupStrings.length); pageIndex++) {
        if (options.canvasTile && pageIndex + 1 !== options.canvasTile.pageNumber) {
            continue; // a further image of a page taller than the canvas size limit: only that page's canvas is saved
        }
        const pageNumberingString = `${pageIndex + 1}`;
        // pageNumberingString = dataUrls.length > 0 ? pageNumberingString : '' // don't put '_1' at the end if only one page. though that may cause more work
        const fileNameAddition = options.fileNameAddition ?? "";
        const tileNumberingString = options.canvasTile ? `_tile${options.canvasTile.tileNumber}` : "";
        const pageFilename = `${imageDir}/${sampleFilename}_${fileNameAddition}${pageNumberingString}${tileNumberingString}.${imageFormat}`;

        if (imageFormat === "png") {
            const dataUrl = dataUrls[pageIndex];
            if (!dataUrl || !dataUrl.split) {
                debug(`error: could not get dataUrl (imageData) for page ${pageIndex + 1} of sample: ${sampleFilename}`);
                continue;
            }
            const imageData = dataUrl.split(";base64,").pop();
            const imageBuffer = Buffer.from(imageData, "base64");

            debug("got image data, saving to: " + pageFilename, DEBUG);
            FS.writeFileSync(pageFilename, imageBuffer, { encoding: "base64" });
        } else if (imageFormat === "svg") {
            const markup = markupStrings[pageIndex];
            if (!markup) {
                debug(`error: could not get markup (SVG data) for page ${pageIndex + 1} of sample: ${sampleFilename}`);
                continue;
            }

            debug("got svg markup data, saving to: " + pageFilename, DEBUG);
            FS.writeFileSync(pageFilename, markup, { encoding: "utf-8" });
        }

        // debug: log memory usage
        // const usage = process.memoryUsage()
        // for (const entry of Object.entries(usage)) {
        //     if (entry[0] === 'rss') {
        //         if (entry[1] > maxRss) {
        //             maxRss = entry[1]
        //             maxRssFilename = pageFilename
        //         }
        //     }
        //     debug(entry[0] + ': ' + entry[1] / (1024 * 1024) + 'mb')
        // }
        // debug('maxRss: ' + (maxRss / 1024 / 1024) + 'mb' + ' for ' + maxRssFilename)
    }
    // debug('maxRss total: ' + (maxRss / 1024 / 1024) + 'mb' + ' for ' + maxRssFilename)

    if (imageFormat === "png" && !options.canvasTile) {
        await saveCutOffPageTiles(sampleFilename, directory, osmdInstance, osmdTestMode, options, DEBUG);
    }

    // await sleep(5000)
    // }) // end read file
}

// OSMD cuts off a canvas at this height (and width) in pixels, the browsers' limit (see
//   OpenSheetMusicDisplay.createOrRefreshRenderBackend()).
const canvasSizeLimit = 32767;

/**
 * Saves the rest of each page that OSMD cut off at the canvas size limit as further images of at most canvasSizeLimit
 * pixels each (<sample filename>_<page number>_tile2.png etc.), so that the images cover the whole page.
 * Each further image is generated like the page's first image, by loading and rendering the sample again (see
 * generateSampleImage()), with the page's canvas showing the page's next rows (see showCanvasTile()).
 * Drawing the rendered sheet again into a moved canvas would be faster, but its image would then depend on a second
 * draw of a layout giving the same as the first, which it didn't before #1795 (D.C. texts and lyric extender lines
 * moved), and it wouldn't draw in batches where the first image was drawn with renderNext().
 * Loading and rendering again repeats exactly what drew the page's first image.
 * @param {string} sampleFilename Filename of the sample.
 * @param {string} directory Directory of the sample.
 * @param {object} osmdInstance The OSMD instance that rendered the sample's first images.
 * @param {boolean} osmdTestMode Whether we are in osmdTestingMode (--osmdtesting), where sample-specific settings apply.
 * @param {object} options The options the sample's first images were generated with.
 * @param {boolean} DEBUG Whether to log debug output.
 */
async function saveCutOffPageTiles (sampleFilename, directory, osmdInstance, osmdTestMode, options, DEBUG) {
    const canvasTiles = [];
    for (const backend of osmdInstance.Drawer?.Backends ?? []) {
        const canvasHeight = backend.getCanvas().height;
        if (canvasHeight < canvasSizeLimit) {
            continue; // not cut off
        }
        const pageHeight = getUncutCanvasHeight(osmdInstance, backend);
        const pageNumber = backend.graphicalMusicPage.PageNumber;
        for (let top = canvasHeight, tileNumber = 2; top < Math.floor(pageHeight); top += canvasSizeLimit, tileNumber++) {
            canvasTiles.push({ pageNumber, tileNumber, top, height: Math.min(canvasSizeLimit, pageHeight - top) });
        }
    }
    for (const canvasTile of canvasTiles) {
        debug(`${sampleFilename}: page ${canvasTile.pageNumber} is taller than the canvas size limit of ${canvasSizeLimit} px, ` +
            `rendering its rows from ${canvasTile.top} px on into tile ${canvasTile.tileNumber}`);
        await generateSampleImage(sampleFilename, directory, osmdInstance, osmdTestMode, { ...options, canvasTile }, DEBUG);
    }
}

/**
 * Returns the height in pixels that OSMD computes for the canvas of a page before cutting it off at the canvas size
 * limit, like OpenSheetMusicDisplay.createOrRefreshRenderBackend() does.
 * @param {object} osmdInstance The OSMD instance that rendered the page.
 * @param {object} backend The page's canvas backend, from osmdInstance.Drawer.Backends.
 * @returns {number} The height of the page's canvas in pixels, without the canvas size limit.
 */
function getUncutCanvasHeight (osmdInstance, backend) {
    const rules = osmdInstance.EngravingRules;
    if (rules.PageFormat && !rules.PageFormat.IsUndefined) {
        return backend.width / rules.PageFormat.aspectRatio;
    }
    const page = backend.graphicalMusicPage;
    // + 0.1: OSMD's fix for the canvas cutting off its bottom pixel
    let height = page.PositionAndShape.Size.height + rules.PageBottomMargin + 0.1 + page.PositionAndShape.BorderTop;
    if (rules.RenderTitle) {
        height += rules.TitleTopDistance;
    }
    return height * osmdInstance.Zoom * 10;
}

/**
 * Lets osmdInstance render a tile of a page instead of the page's top, until the returned function is called:
 * the page's canvas gets the tile's height, and the page is drawn shifted up by the tile's top,
 * so that the canvas shows the page's rows from canvasTile.top on. Works for render() and renderNext().
 * @param {object} osmdInstance The OSMD instance.
 * @param {{pageNumber: number, top: number, height: number}} canvasTile The page, and the tile's top and height in pixels.
 * @returns {Function} Function that lets osmdInstance render whole pages again.
 */
function showCanvasTile (osmdInstance, canvasTile) {
    // OpenSheetMusicDisplay.createOrRefreshRenderBackend() creates a canvas backend for each page of a render,
    //   renderNext() also for a page its batch reaches
    const createBackend = osmdInstance.createBackend;
    osmdInstance.createBackend = function (type, page, idOverride) {
        const backend = createBackend.call(this, type, page, idOverride);
        if (page?.PageNumber === canvasTile.pageNumber) {
            const resize = backend.resize.bind(backend);
            backend.resize = (width) => resize(width, canvasTile.height);
            const scale = backend.scale.bind(backend);
            // the drawer scales the canvas to the zoom right before drawing the page, also in each batch of renderNext(),
            //   whose resize() before it resets the canvas' transformation
            backend.scale = (factor) => {
                backend.translate(0, -canvasTile.top);
                scale(factor);
            };
        }
        return backend;
    };
    return () => {
        delete osmdInstance.createBackend; // OpenSheetMusicDisplay.prototype.createBackend again
    };
}

function debug (msg, debugEnabled = true) {
    if (debugEnabled) {
        console.log("[generateImages] " + msg);
    }
}

/**
 * Returns the OSMD options for the skyline calculation given as the 10th command line argument (skyBottomLinePreference):
 * with "--batch", the pixel-based batch calculation (drawing the measures on a canvas and reading its pixels),
 * which OSMD uses if EngravingRules.UseGeometricSkyBottomLineCalculation is false, else the default geometric calculation.
 * @returns {object} The options for osmd.setOptions().
 */
function makeSkyBottomLineOptions() {
    // skyBottomLinePreference assumed to be globally set
    if (skyBottomLinePreference === "--batch") {
        return {
            useGeometricSkyBottomLineCalculation: false,
            skyBottomLineBatchMinMeasures: 0, // use batch algorithm only
        };
    }
    return {};
}

/**
 * Renders the sample loaded into osmdInstance. Normally by one render() call; in osmdTestingMode, a sample with
 * "renderNext" in its filename is instead rendered incrementally ("system by system", see
 * OpenSheetMusicDisplay.renderNext()), one system per batch until the whole sheet is drawn, so that the visual
 * regression tests cover the incremental rendering path as well, e.g. the copyright being drawn below the last
 * system (#1710). A finished incremental render should look the same as a normal render() of the sample.
 * @param {string} sampleFilename Filename of the sample, selects the rendering method.
 * @param {object} osmdInstance The OSMD instance the sample was loaded into.
 * @param {boolean} osmdTestMode Whether we are in osmdTestingMode (--osmdtesting), where sample-specific settings apply.
 */
function renderOsmdTestSample(sampleFilename, osmdInstance, osmdTestMode) {
    const isTestRenderNext = osmdTestMode && sampleFilename.includes("renderNext");
    if (!isTestRenderNext) {
        osmdInstance.render();
        return;
    }
    // one system per batch, like scrolling through the score. The final batch draws the last system and the copyright.
    const maxBatches = osmdInstance.Sheet.SourceMeasures.length + 2; // safety limit, a batch renders at least one measure
    let result = osmdInstance.renderNext({ systems: 1 });
    for (let batch = 1; !result.done && batch < maxBatches; batch++) {
        result = osmdInstance.renderNext({ systems: 1 });
    }
}

function setOsmdTestOptionsBeforeLoad(sampleFilename, options, osmdInstance) {
    // set sample-specific options for OSMD visual regression testing
    let includeSkyBottomLine = false;
    const isFunctionTestAutobeam = sampleFilename.startsWith("OSMD_function_test_autobeam");
    const isFunctionTestAutoColoring = sampleFilename.startsWith("OSMD_function_test_auto-custom-coloring");
    const isFunctionTestSystemAndPageBreaks = sampleFilename.startsWith("OSMD_Function_Test_System_and_Page_Breaks");
    const isFunctionTestDrawingRange = sampleFilename.startsWith("OSMD_function_test_measuresToDraw_");
    const defaultOrCompactTightMode = sampleFilename.startsWith("OSMD_Function_Test_Container_height") ? "compacttight" : "default";
    const isTestFlatBeams = sampleFilename.startsWith("test_drum_tuplet_beams");
    const isTestEndClefStaffEntryBboxes = sampleFilename.startsWith("test_end_measure_clefs_staffentry_bbox");
    const isTestPageBreakImpliesSystemBreak = sampleFilename.startsWith("test_pagebreak_implies_systembreak");
    const isTestPageBottomMargin0 = sampleFilename.includes("PageBottomMargin0");
    const isTestTupletBracketTupletNumber = sampleFilename.includes("test_tuplet_bracket_tuplet_number");
    const isTestCajon2NoteSystem = sampleFilename.includes("test_cajon_2-note-system");
    const isTestOctaveShiftInvisibleInstrument = sampleFilename.includes("test_octaveshift_first_instrument_invisible");
    const isTestPedalInvisibleInstrument = sampleFilename.includes("test_pedal_systembreak_first_instrument_invisible");
    const isTextOctaveShiftExtraGraphicalMeasure = sampleFilename.includes("test_octaveshift_extragraphicalmeasure");
    const isTestWedgeMultilineCrescendo = sampleFilename.includes("test_wedge_multiline_crescendo");
    const isTestWedgeMultilineDecrescendo = sampleFilename.includes("test_wedge_multiline_decrescendo");
    const isTestWavyLineMultilineExtraGraphicalMeasure = sampleFilename.includes("test_wavy_line_multiline_extragraphicalmeasure");
    const isTestSlidesStandardAndTabStaff = sampleFilename.includes("test_slides_standard_and_tab_staff");
    const isTestInstructionOnlyEndpoints = sampleFilename.startsWith("test_instruction_only_");
    const isTestPartAbbreviationsPartlyMissing = sampleFilename.includes("test_part_abbreviations_partly_missing");
    const isTestPartAbbreviationSingleStaff = sampleFilename.includes("test_part_abbreviation_single_staff");
    const isTestPartGroupNames = sampleFilename.includes("test_group_name");
    const isTestComposerAboveFine = sampleFilename.startsWith("test_composer_above_fine_end_of_first_system");
    // a courtesy key signature at a system break in the alto and bass clef, see test_key_signature_courtesy_clefs: systems as in the file
    const isTestKeySignatureCourtesyClefs = sampleFilename.startsWith("test_key_signature_courtesy_clefs");
    // courtesy key and time signatures of different widths at system breaks, see test_courtesy_signatures_staff_ends: systems as in the file
    const isTestCourtesySignaturesStaffEnds = sampleFilename.startsWith("test_courtesy_signatures_staff_ends");
    const isTestTabRhythmDots = sampleFilename.startsWith("test_tab_rhythm_dots.");
    const isTestTabSlideLineTypes = sampleFilename.startsWith("test_tab_slide_line_types");
    const isTestTabTieXmlPlacement = sampleFilename.startsWith("test_tab_tie_xml_placement.");
    const isTestTabNoteColors = sampleFilename.startsWith("test_tab_note_colors.");
    const isTestTabFretFontWeight = sampleFilename.startsWith("test_tab_fret_font_weight.");
    const isTestTabTuningLetters = sampleFilename.startsWith("test_tab_tuning_letters.");
    const isTestTabs4Strings = sampleFilename.includes("test_tabs_4_strings");
    const isTestFingeringLeft = sampleFilename.includes("test_fingering_left");
    const isTestArticulationAboveNote = sampleFilename.includes("test_accent_above_except_piano_left_hand");
    const isTestAlignRests = sampleFilename.includes("alignrests");
    const isTestRestOnlyWholeMeasure = sampleFilename.includes("test_rest_only_measures_whole_measure_rest");
    const isTestHeavyBarline = sampleFilename.includes("test_barline_heavy-heavy_mid_score");
    const isTestTupletRatioed = sampleFilename.includes("test_tuplet_ratioed");
    const isTestDrawFromMeasureNumber9ClefChange = sampleFilename.includes("test_drawFromMeasureNumber_9_respect_earlier_clef_changes");
    const isTestDrawFromMeasureNumber2TempoMarkings = sampleFilename.includes("test_drawFromMeasureNumber_2_tempo_markings");
    const isTestOctaveShiftMultiline = sampleFilename.includes("test_octaveshift_multiline");
    const isTestMeasureNumbersOnlyAtSystemStart = sampleFilename.includes("test_measure_numbers_only_at_system_start");
    // the second half of a measure split for a system break, see test_grace_notes_only_measure*: systems as in the file
    const isTestGraceNotesOnlyMeasure = sampleFilename.startsWith("test_grace_notes_only_measure");
    // a word continued in the next system, see test_lyrics_dash_continued_in_next_system: systems as in the file
    const isTestLyricsDashContinuedInNextSystem = sampleFilename.startsWith("test_lyrics_dash_continued_in_next_system");
    // tab ties across system breaks, see test_tab_hammer-on_pull-off_tie_across_system_breaks: systems as in the file
    const isTestTabTiesAcrossSystemBreaks = sampleFilename.startsWith("test_tab_hammer-on_pull-off_tie_across_system_breaks");
    const isTestTabChordSlidesAcrossSystemBreaks = sampleFilename.startsWith("test_tabs_chord_slide_indices_system_break.");
    // a key and time change at a system break (courtesy signatures), see test_hidden_staff_clef_key_time: systems as in the file
    const isTestHiddenStaffClefKeyTime = sampleFilename.startsWith("test_hidden_staff_clef_key_time");
    // multiple rest measures ending at the system and page breaks of the file, see test_multiple_rest_measures_auto_xml_breaks
    const isTestMultipleRestMeasuresXmlBreaks = sampleFilename.startsWith("test_multiple_rest_measures_auto_xml_breaks");
    // pedal signs under beams far below the staff, one system per case, see test_pedal_signs_below_beams: systems as in the file
    const isTestPedalSignsBelowBeams = sampleFilename.startsWith("test_pedal_signs_below_beams");
    // the line and sign attributes of pedals, a system per line attribute, see test_pedal_line_and_sign: systems as in the file
    const isTestPedalLineAndSign = sampleFilename.startsWith("test_pedal_line_and_sign");
    // pedal lines without the start or end hook (resume, discontinue), into the next system, see test_pedal_resume_discontinue
    const isTestPedalResumeDiscontinue = sampleFilename.startsWith("test_pedal_resume_discontinue");
    // pedal lines pressed at a hidden whole-measure rest, low notes before it, a system per case, see test_pedal_at_whole_measure_rest
    const isTestPedalAtWholeMeasureRest = sampleFilename.startsWith("test_pedal_at_whole_measure_rest");
    const isTestCopyrightBelowLastSystem = sampleFilename.includes("copyright_below_last_system");
    const isTestFirstPageCreditWords = sampleFilename.startsWith("test_first_page_credit_words");
    const isTestOptimizeExtremeLedgerBeams = sampleFilename.includes("test_beam_intersecting_ledger_lines") && !process.argv.includes("--native-vexflow");
    osmdInstance.EngravingRules.loadDefaultValues(); // note this may also be executed in setOptions below via drawingParameters default
    if (isTestEndClefStaffEntryBboxes) {
        options.drawBoundingBoxString = "VexFlowStaffEntry";
        options.fileNameAddition = "bbox" + options.drawBoundingBoxString + "_";
    }
    let drawFromMeasureNumber = 1;
    let drawUpToMeasureNumber = Number.MAX_SAFE_INTEGER;
    if (isFunctionTestDrawingRange) {
        drawFromMeasureNumber = 9;
        drawUpToMeasureNumber = 12;
    } else if (isTestDrawFromMeasureNumber9ClefChange) {
        drawFromMeasureNumber = 9;
    } else if (isTestDrawFromMeasureNumber2TempoMarkings) {
        drawFromMeasureNumber = 2;
    }
    osmdInstance.setOptions({
        autoBeam: isFunctionTestAutobeam, // only set to true for function test autobeam
        coloringMode: isFunctionTestAutoColoring ? 2 : 0,
        coloringSetCustom: isFunctionTestAutoColoring ? ["#d82c6b", "#F89D15", "#FFE21A", "#4dbd5c", "#009D96", "#43469d", "#76429c", "#ff0000"] : undefined,
        colorStemsLikeNoteheads: isFunctionTestAutoColoring,
        drawingParameters: defaultOrCompactTightMode, // note: default resets all EngravingRules. could be solved differently
        drawFromMeasureNumber: drawFromMeasureNumber,
        drawUpToMeasureNumber: drawUpToMeasureNumber,
        drawMeasureNumbersOnlyAtSystemStart: isTestMeasureNumbersOnlyAtSystemStart,
        newSystemFromXML: isFunctionTestSystemAndPageBreaks || isTestMeasureNumbersOnlyAtSystemStart || isTestGraceNotesOnlyMeasure ||
            isTestLyricsDashContinuedInNextSystem || isTestTabTiesAcrossSystemBreaks || isTestTabChordSlidesAcrossSystemBreaks ||
            isTestHiddenStaffClefKeyTime ||
            isTestMultipleRestMeasuresXmlBreaks || isTestPedalSignsBelowBeams || isTestPedalLineAndSign || isTestPedalResumeDiscontinue ||
            isTestPedalAtWholeMeasureRest || isTestComposerAboveFine,
        newSystemFromNewPageInXML: isTestPageBreakImpliesSystemBreak,
        newPageFromXML: isFunctionTestSystemAndPageBreaks || isTestMultipleRestMeasuresXmlBreaks,
        pageBackgroundColor: "#FFFFFF", // reset by drawingparameters default
        pageFormat: pageFormat, // reset by drawingparameters default,
        ...makeSkyBottomLineOptions()
    });
    if (options.darkMode) {
        osmdInstance.setOptions({darkMode: true}); // note that we set pageBackgroundColor above, so we need to overwrite it here.
    }
    if (options.drawHiddenNotes) {
        osmdInstance.setOptions({drawHiddenNotes: true}); // before load(), which creates the beams of the hidden notes
    }
    // note that loadDefaultValues() may be executed in setOptions with drawingParameters default
    //osmdInstance.EngravingRules.RenderSingleHorizontalStaffline = true; // to use this option here, place it after setOptions(), see above
    includeSkyBottomLine = options.skyBottomLine ?? false; // apparently es6 doesn't have ?? operator
    osmdInstance.drawSkyLine = includeSkyBottomLine; // if includeSkyBottomLine, draw skyline and bottomline, else not
    osmdInstance.drawBottomLine = includeSkyBottomLine;
    if (includeSkyBottomLine) {
        options.fileNameAddition = "skybottomline_";
    }
    osmdInstance.setDrawBoundingBox(options.drawBoundingBoxString, false); // false: don't render (now). also (re-)set if undefined!
    if (isTestFlatBeams) {
        osmdInstance.EngravingRules.FlatBeams = true;
        // osmdInstance.EngravingRules.FlatBeamOffset = 30;
        osmdInstance.EngravingRules.FlatBeamOffset = 10;
        osmdInstance.EngravingRules.FlatBeamOffsetPerBeam = 10;
    } else {
        osmdInstance.EngravingRules.FlatBeams = false;
    }
    if (isTestPageBottomMargin0) {
        osmdInstance.EngravingRules.PageBottomMargin = 0;
    }
    if (isTestTupletBracketTupletNumber) {
        osmdInstance.EngravingRules.TupletNumberLimitConsecutiveRepetitions = true;
        osmdInstance.EngravingRules.TupletNumberMaxConsecutiveRepetitions = 2;
        osmdInstance.EngravingRules.TupletNumberAlwaysDisableAfterFirstMax = true; // necessary to trigger bug
    }
    if (isTestCajon2NoteSystem) {
        osmdInstance.EngravingRules.PercussionUseCajon2NoteSystem = true;
    }
    if (isTextOctaveShiftExtraGraphicalMeasure ||
        isTestOctaveShiftInvisibleInstrument ||
        isTestPedalInvisibleInstrument ||
        isTestWedgeMultilineCrescendo ||
        isTestWedgeMultilineDecrescendo ||
        isTestWavyLineMultilineExtraGraphicalMeasure ||
        isTestInstructionOnlyEndpoints ||
        isTestSlidesStandardAndTabStaff ||
        isTestPartAbbreviationsPartlyMissing ||
        isTestPartAbbreviationSingleStaff ||
        isTestPartGroupNames ||
        isTestKeySignatureCourtesyClefs ||
        isTestCourtesySignaturesStaffEnds) {
        osmdInstance.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
    }
    if (isTestPartAbbreviationSingleStaff) {
        osmdInstance.EngravingRules.RenderPartAbbreviationsForSingleStaff = true;
    }
    if (isTestTabSlideLineTypes || isTestTabTieXmlPlacement) {
        osmdInstance.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
    }
    if (isTestTabRhythmDots || isTestTabNoteColors) {
        osmdInstance.EngravingRules.TabRhythmRendered = true;
    }
    if (isTestTabFretFontWeight) {
        osmdInstance.EngravingRules.TabFretFontWeight = "bold";
    }
    if (isTestTabTuningLetters) {
        osmdInstance.EngravingRules.TabTuningLettersRendered = true;
        osmdInstance.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
    }
    if (isTestTabs4Strings) {
        osmdInstance.EngravingRules.TabKeySignatureSpacingAdded = false;
        osmdInstance.EngravingRules.TabTimeSignatureSpacingAdded = false;
        // more compact rendering. These are basically just aesthetic options, as a showcase.
    }
    if (isTestFingeringLeft) {
        osmdInstance.EngravingRules.FingeringPosition = 2;
        osmdInstance.EngravingRules.FingeringPositionFromXML = false;
    }
    if (isTestArticulationAboveNote) {
        osmdInstance.EngravingRules.ArticulationAboveNoteForStemUp = true;
    }
    if (isTestAlignRests) {
        osmdInstance.EngravingRules.AlignRests = 1; // true. 0 = false (default), 2 = auto
    }
    if (isTestRestOnlyWholeMeasure) {
        osmdInstance.EngravingRules.DrawRestOnlyMeasuresAsWholeMeasureRest = true;
    }
    if (isTestHeavyBarline) {
        osmdInstance.EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures = false;
    }
    if (isTestTupletRatioed) {
        osmdInstance.EngravingRules.TupletsRatioed = true;
    }
    if (isTestOctaveShiftMultiline) {
        osmdInstance.EngravingRules.RenderXMeasuresPerLineAkaSystem = 1; // render 1 measure per "line" -> multiline
    }
    if (isTestCopyrightBelowLastSystem) {
        osmdInstance.EngravingRules.RenderCopyright = true; // default false. the copyright (<rights>) is drawn below the last system
        osmdInstance.EngravingRules.NewSystemAtXMLNewSystemAttribute = true; // the sample's system breaks -> 4 systems regardless of width
    }
    if (isTestFirstPageCreditWords) {
        osmdInstance.EngravingRules.ReadFirstPageCreditWords = true;
    }
    if (isTestOptimizeExtremeLedgerBeams) {
        osmdInstance.EngravingRules.OptimizeExtremeLedgerBeams = true;
    }
    return options;
}

function setOsmdTestOptionsAfterLoad(sampleFilename, options, osmdInstance) {
    if (options.staffVisibility) {
        for (const key of Object.keys(options.staffVisibility)) {
            osmdInstance.Sheet.Instruments[0].Staves[key].Visible = options.staffVisibility[key];
        }
    }

    const isTestOctaveShiftInvisibleInstrument = sampleFilename.includes("test_octaveshift_first_instrument_invisible");
    const isTestPedalInvisibleInstrument = sampleFilename.includes("test_pedal_systembreak_first_instrument_invisible");
    const isTestInvisibleMeasureNotAffectingLayout = sampleFilename.includes("test_invisible_measure_not_affecting_layout");
    const isTestWordsDirectionLostWhenFirstInstrumentInvisible = sampleFilename.includes("test_words_direction_lost_when_first_instrument_invisible");
    const isTestTransposeEnharmonic9 = sampleFilename.includes("test_transpose_enharmonic_9");
    const isTestTransposingCsharpMajorToC = sampleFilename.includes("test_transposing_csharp_major_to_c");
    const isTestTransposingGflatMajor = sampleFilename.includes("test_transposing_gflat_major");
    const isTestTransposingFsharpMajorEsharp = sampleFilename.includes("test_transposing_fsharp_major_e_sharp");
    const isTestTransposingIntervalSpelling = sampleFilename.includes("test_transposing_interval_spelling");
    const isTestTransposingIntervalChordSpelling = sampleFilename.includes("test_transposing_interval_chord_spelling");
    // one OSMD instance renders all samples: set its TransposeCalculator for each sample,
    //   so that the samples after the interval samples (in directory order) don't use their calculator.
    osmdInstance.TransposeCalculator = isTestTransposingIntervalSpelling || isTestTransposingIntervalChordSpelling ?
        new OSMD.IntervalTransposeCalculator() : new OSMD.TransposeCalculator();

    if (isTestOctaveShiftInvisibleInstrument ||
        isTestPedalInvisibleInstrument ||
        isTestWordsDirectionLostWhenFirstInstrumentInvisible
    ) {
        osmdInstance.Sheet.Instruments[0].Visible = false;
    }
    if (isTestInvisibleMeasureNotAffectingLayout) {
        if (osmdInstance.Sheet.Instruments[1]) { // some systems can't handle ?. in this script (just a safety check anyways)
            osmdInstance.Sheet.Instruments[1].Visible = false;
        }
    }
    if (isTestTransposeEnharmonic9) {
        osmdInstance.Sheet.Transpose = 9;
        osmdInstance.updateGraphic();
    }
    if (isTestTransposingCsharpMajorToC) {
        osmdInstance.Sheet.Transpose = -1;
        osmdInstance.updateGraphic();
    }
    if (isTestTransposingGflatMajor) {
        osmdInstance.Sheet.Transpose = -2;
        osmdInstance.updateGraphic();
    }
    if (isTestTransposingFsharpMajorEsharp) {
        osmdInstance.Sheet.Transpose = 6;
        osmdInstance.updateGraphic();
    }
    if (isTestTransposingIntervalSpelling) {
        osmdInstance.Sheet.Transpose = -2;
        osmdInstance.updateGraphic();
    }
    if (isTestTransposingIntervalChordSpelling) {
        osmdInstance.Sheet.Transpose = 1;
        osmdInstance.updateGraphic();
    }

    return options;
}

init();
