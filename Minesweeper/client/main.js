
"use strict";
/*tslint:disabled*/

console.log('At start of main.js');

let TILE_SIZE = 24;
const DIGIT_HEIGHT = 32;
const DIGIT_WIDTH = 20;
const DIGITS = 5;

const MAX_WIDTH = 250;
const MAX_HEIGHT = 250;
const MAX_BINOMIAL_N = 65000;

const CYCLE_DELAY = 100;  // minimum delay in milliseconds between processing cycles

// offset 0 - 8 are the numbers and the bomb, hidden and flagged images are defined below
const BOMB = 9;
const HIDDEN = 10;
const FLAGGED = 11;
const FLAGGED_WRONG = 12;
const EXPLODED = 13;
const SKULL = 14;
const START = 15;

const MINUS = 10;

const PLAY_CLIENT_SIDE = true;

let ALWAYS_LOCK_MINE_COUNTER = false;

//let BINOMIAL;
let binomialCache;

// holds the images
const images = [];
let imagesLoaded = 0;
const led_images = [];

let canvasLocked = false;   // we need to lock the canvas if we are auto playing to prevent multiple threads playing the same game

class KeyBind {
    static LEFT_CLICK_KEY = 'e';                 // Pressing this key in play mode acts the same as the left mouse button
    static RIGHT_CLICK_KEY = 'w';                // Pressing this key in play mode acts the same as the right mouse button
    static NEW_GAME = ' ';                       // Pressing this key in play mode when the game is completed starts a new game
}

class Palette {
    static SAFE = "#00FF00";
    static MINE = "#FF0000";
    static GUESS = "orange";
}

const canvas = document.getElementById('myCanvas');
const ctx = canvas.getContext('2d');

const docMinesLeft = document.getElementById('myMinesLeft');
const ctxBombsLeft = docMinesLeft.getContext('2d');

const canvasHints = document.getElementById('myHints');
const ctxHints = canvasHints.getContext('2d');

let analysisBoard;
let gameBoard;
let board;

let oldrng = false;

// define the whole board and set the event handlers for the file drag and drop
const wholeBoard = document.getElementById('wholeboard');
wholeBoard.ondrop = dropHandler;
wholeBoard.ondragover = dragOverHandler;

// define the other html elements we need
const tooltip = document.getElementById('tooltip');
const reductionCheckBox = document.getElementById("reduction");
const autoPlayCheckBox = document.getElementById("autoplay");
const showHintsCheckBox = document.getElementById("showhints");
const acceptGuessesCheckBox = document.getElementById("acceptguesses");
const seedText = document.getElementById("seed");
const gameTypeSafe = document.getElementById("gameTypeSafe");
const gameTypeZero = document.getElementById("gameTypeZero");
const switchButton = document.getElementById("switchButton");
const analysisButton = document.getElementById("AnalysisButton");
const messageBar = document.getElementById("messageBar");
const messageLine = document.getElementById("messageLine");
const messageBarBottom = document.getElementById("messageBarBottom");
const messageLineBottom = document.getElementById("messageLineBottom");
const buttonBar = document.getElementById("buttonBar");
const exportToPtta = document.getElementById("exportToPtta");
const exportToLlama = document.getElementById("exportToLlama");
const downloadBar = document.getElementById("downloadBar");
const title = document.getElementById("title");
const lockMineCount = document.getElementById("lockMineCount");
const buildMode = document.getElementById("buildMode");
const docPlayStyle = document.getElementById("playstyle");
const docTileSize = document.getElementById("tilesize");
const docFastPlay = document.getElementById("fastPlay");
const docNgMode = document.getElementById("noGuessMode");
const docHardcore = document.getElementById("hardcore");
const docOverlay = document.getElementById("overlay");
//const docAnalysisParm = document.getElementById("analysisParm");
const urlQueryString = document.getElementById("urlQueryString");

const docBeginner = document.getElementById("beginner");
const docIntermediate = document.getElementById("intermediate");
const docExpert = document.getElementById("expert");
const docCustom = document.getElementById("custom");
const docWidth = document.getElementById("width");
const docHeight = document.getElementById("height");
const docMines = document.getElementById("mines");

const copyToPlayerButton = document.getElementById("copyToPlayer");

// define the save buttons and assign their event functions
const downloadMBF = document.getElementById('savembf');
const downloadPosition = document.getElementById('saveposition');

downloadMBF.onclick = saveMBF;
downloadPosition.onclick = savePosition;

// variables for display expand or shrink
let isExpanded = false;
let originalLeftBoard = 185;
let originalTopHeight = 60
let originalLeftMessage = 185;
let tooltipOnLeft = false;

let hasTouchScreen = false;
let supportsInputDeviceCapabilities = false;

//variables for left-click flag
let leftClickFlag = false;

// elements used in the local storage modal - wip
const localStorageButton = document.getElementById("localStorageButton");
const localStorageModal = document.getElementById("localStorage");
const localStorageSelection = document.getElementById("localStorageSelection");

//properties panel
const propertiesPanel = document.getElementById("properties");

// elements used in the no guess build modal
const ngModal = document.getElementById("noGuessBuilder");
const ngText = document.getElementById("ngText");

let analysisMode = false;
let replayMode = false;
let replayData = null;
let replayStep = 0;
let replayInterrupt = false;
let replaying = false;

let previousBoardHash = 0;
let previousAnalysisQuery = "";
let justPressedAnalyse = false;
let dragging = false;  //whether we are dragging the cursor
let dragTile;          // the last tile dragged over
let dragButton;         // the button being pressed which dragging
let hoverTile;         // tile the mouse last moved over
let analysing = false;  // try and prevent the analyser running twice if pressed more than once

let learningMode = false;

// Probability X-Ray variables
const XRAY_TITLE = "Probability X-Ray"
let doProbabilityXRay = false;
const xRayPanel = document.getElementById("xRayPanel");
const xRayLaunchButton = document.getElementById("xRayLaunchButton");
const xRayPanelHeader = document.getElementById("xRayPanelHeader");
let xRayHash = 0;   // hash when the x-ray was taken, if the current board is different don't show the values
let xRayBoardUID = 0;
let xRayLabel = document.getElementById("xRayLabel");
let xRayPe = null;

let lastFileHandle = null;

let exportParms = null;

const urlParams = new URLSearchParams(window.location.search);

const filePickerAvailable = ('showSaveFilePicker' in window);

// things to do when the page visibility changes
function visibilityChange() {

    //console.log("visibility changed to " + document.visibilityState);
     
}


// things to do to get the game up and running
async function startup() {

    console.log("At start up...");

    if (filePickerAvailable) {
        console.log("Browser supports Save File Picker dialogue");
    } else {
        console.log("Browser does not support Save File Picker dialogue - files will be downloaded instead");
        downloadMBF.innerText = "Download MBF";
        downloadPosition.innerText = "Download position";
    }

    // do we have a touch screen?
    hasTouchScreen = false;
    if ("maxTouchPoints" in navigator) {
        hasTouchScreen = navigator.maxTouchPoints > 0;
    }
    if (hasTouchScreen) {
        console.log("Device supports touch screen");
    } else {
        console.log("Device does not supports touch screen");
        document.getElementById("leftClickFlag").style.display = "none"; 
    }

    // does the device have a hover capability. If not then don't show the X-Ray button
    if (!window.matchMedia('(hover: hover)').matches) {
        xRayLaunchButton.style.display = "none";
    }

    try {
        let idc = new InputDeviceCapabilities();
        supportsInputDeviceCapabilities = true;
    } catch {
        supportsInputDeviceCapabilities = false;
    }
    console.log("Browser supports Input Device Capabilities: " + supportsInputDeviceCapabilities);

    loadSettings()

    // set this if necessary based on the settings
    if (ALWAYS_LOCK_MINE_COUNTER) {
        lockMineCount.checked = true;
    }

    localStorageButton.style.display = "none";

    const rngParm = urlParams.get('rng');
    if (rngParm == "old") {
        oldrng = true;
        console.log("Using old rng");
    }

    let seed = urlParams.get('seed');
    if (seed == null) {
        seed = 0;
    } else {
        seedText.value = seed;
    }

    const start = urlParams.get('start');

    const boardSize = urlParams.get('board');

    // see whether hard code mode has been requested
    const mode = urlParams.get('mode');
    if (mode == 'hardcore') {
        console.log("Hard core mode requested");
        autoPlayCheckBox.checked = false;
        docHardcore.checked = true;
        showHintsCheckBox.checked = false;
        docOverlay.value = "none";
    }

    let width = 30;
    let height = 16;
    let mines = 99;
    if (boardSize != null) {
        const size = boardSize.split("x");

        if (size.length != 3) {
            console.log("board parameter is invalid: " + boardSize);
        } else {
            width = parseInt(size[0]);
            height = parseInt(size[1]);
            mines = parseInt(size[2]);

            if (isNaN(width) || isNaN(height) || isNaN(mines)) {
                console.log("board parameter is invalid: " + boardSize);
                width = 30;
                height = 16;
                mines = 99;
            }
            width = Math.min(width, MAX_WIDTH);
            height = Math.min(height, MAX_HEIGHT);
            mines = Math.min(mines, width * height - 1);
        }
    }

    docMinesLeft.width = DIGIT_WIDTH * DIGITS;
    docMinesLeft.height = DIGIT_HEIGHT;

    //const BINOMIAL = new Binomial(MAX_WIDTH * MAX_HEIGHT + 10, 500);
    const BINOMIAL = new Binomial(MAX_BINOMIAL_N, 1000);
    binomialCache = new BinomialCache(5000, 1000, BINOMIAL);
    console.log("Binomials calculated");

    //window.addEventListener("beforeunload", (event) => exiting(event));

    // add a listener for mouse clicks on the canvas
    canvas.addEventListener("mousedown", (event) => mouseDownEvent(event));
    canvas.addEventListener("mouseup", (event) => mouseUpEvent(event));
    canvas.addEventListener('mousemove', (event) => followCursor(event));
    canvas.addEventListener('wheel', (event) => followCursor(event));
    canvas.addEventListener('wheel', (event) => on_mouseWheel(event));
    canvas.addEventListener('mouseenter', (event) => on_mouseEnter(event));
    canvas.addEventListener('mouseleave', (event) => on_mouseLeave(event));

    document.addEventListener("visibilitychange", visibilityChange);

    docMinesLeft.addEventListener('wheel', (event) => on_mouseWheel_minesLeft(event));

    // add some hot key 
    document.addEventListener('keydown', event => { onKeyDownEvent(event) });
    document.addEventListener('keyup', event => { onKeyUpEvent(event) });

    // make the properties div draggable
    dragElement(propertiesPanel);
    dragElement(xRayPanel);

    // set the board details
    setBoardSizeOnGUI(width, height, mines);

    // read the url string before it gets over written by the new game processing
    const analysis = urlParams.get('analysis');

    const queryB = urlParams.get('b');
    const queryM = urlParams.get('m');

    // initialise the solver for newGame
    await solver();

    // create the playable game;
    //await newGame(width, height, mines, seed, analysis == null && start == null);
    //gameBoard = board;

    // create the playable game;
    if (queryB != null && queryM != null) {
        try {
            const arrays = interpretBMParms(queryB, queryM);
            newGameFromArray(arrays);
            urlQueryString.checked = false;
        } catch (e) {
            console.error(e);
            await newGame(width, height, mines, seed, analysis == null && start == null);
        }
 
    } else {
        await newGame(width, height, mines, seed, analysis == null && start == null);
    }
    gameBoard = board;

    

    // if we have an analysis query string then decompress it and set it up
    if (analysis != null) {

        urlQueryString.checked = true;

        const compressor = new Compressor();

        width = compressor.decompressNumber(analysis.substring(0, 2));
        height = compressor.decompressNumber(analysis.substring(2, 4));
        mines = compressor.decompressNumber(analysis.substring(4, 8));

        let boardData = compressor.decompress(analysis.substring(8));
        if (boardData.length != width * height) {
            console.log("Analysis data doesn't fit the board - ignoring it");
        } else {
            const newLine = "\n";

            let boardString = width + "x" + height + "x" + mines + newLine;
            for (let i = 0; i < boardData.length; i = i + width) {
                boardString = boardString + boardData.substring(i, i + width) + newLine;
            }

            console.log(boardString);

            await newBoardFromString(boardString, true, false);

            // make the analysis board this board
            analysisBoard = board;

            // and switch the display board back to the game board
            board = gameBoard;

         }
    }

    // create an initial analysis board if we haven't already done so
    if (analysisBoard == null) {
        analysisBoard = new Board(1, 30, 16, 0, seed, "");
        analysisBoard.setAllZero();

    } else {
        await switchToAnalysis(true);
    }

    setInterval(checkBoard, 1000);

    if (start != null) {
        //showHintsCheckBox.checked = false;
        const tile = board.getTile(start);
        if (tile != null) {
            tile.is_start = true;
            draw(tile.x, tile.y, START)
        }
        //const message = buildMessageFromActions([new Action(tile.x, tile.y, 1, ACTION_CLEAR)], true);
        //await sendActionsMessage(message);
        //board.setStarted();

    }

    //bulkRun(21, 12500, false);  // seed '21' Played 12500 won 5192
    //bulkRun(321, 10000, false);  // seed 321 played 10000 won 4121   05/08/26
    //bulkRun(0, 1000, false);  // classic: seed '0' Won 424/1000 (42.40%)
    //bulkRun(0, 1000, true);  // modern: seed '0' Won 546/1000 (54.60%)

    //bulkRunNFEfficiency(463461, 10000, 16, 16, 40);

    showMessage("Welcome to minesweeper solver dedicated to Annie");
}

function setBoardSizeOnGUI(width, height, mines) {

    // set the board details
    if (width == 30 && height == 16 && mines == 99) {
        docExpert.checked = true;
    } else if (width == 16 && height == 16 && mines == 40) {
        docIntermediate.checked = true;
    } else if (width == 9 && height == 9 && mines == 10) {
        docBeginner.checked = true;
    } else {
        docCustom.checked = true;
        docWidth.value = width;
        docHeight.value = height;
        docMines.value = mines;
    }

}

// launch a floating window to store/retrieve from local storage
function openLocalStorage() {

    console.log("There are " + localStorage.length + " items in local storage");

    // remove all the options from the selection
    localStorageSelection.length = 0;

    // iterate localStorage
    for (let i = 0; i < localStorage.length; i++) {

        // set iteration key name
        const key = localStorage.key(i);

        const option = document.createElement("option");
        option.text = key;
        option.value = key;
        localStorageSelection.add(option);

        // use key name to retrieve the corresponding value
        const value = localStorage.getItem(key);

        // console.log the iteration key and value
        console.log('Key: ' + key + ', Value: ' + value);

    }

    localStorageModal.style.display = "block";

}

function copyToPlayer() {

    console.log("Copying analysis board to the Player");

    const boardAsString = board.getPositionData();

    const arrays = stringToArray(boardAsString);
    if (arrays == null) {
        showMessage("The analysis board doesn't contain data for a complete game");
        return;
    } else {
        //exportParms = null;
        //showExportButtons(false);  // efficiency export buttons
        switchToAnalysis(false)  // got to PLayer mode
        newGameFromArray(arrays);  // create the new game
        showMessage("Game " + board.width + "x" + board.height + "/" + board.num_bombs + " created on the Player.");
    }
    

}

function clickedProbabilityXRay() {
    
    if (doProbabilityXRay) {
         xRayLaunchButton.className = ""; 
         xRayPanel.style.display = "none";
    } else {
         xRayLaunchButton.className = "selected";
         xRayPanel.style.display = "block";
    }

    doProbabilityXRay = !doProbabilityXRay;
}

async function runProbabilityXRay() {

    if (board.getHashValue() == xRayHash && board.uid == xRayBoardUID) {
        return;
    }

    if (canvasLocked) {
        console.log("The canvas is logically locked - this happens while the previous click is being processed");
        return;
    } 

    canvasLocked = true;
    xRayHash = board.getHashValue();
    xRayBoardUID = board.uid;

    //updateLabel(xRayLabel, "Processing...");
    xRayLabel.innerHTML = "Processing";
    await sleep(1);

    console.log("Performing probability x-ray for board with hash " + xRayHash);

    const pe = solver.runProbabilityEngine(board, [], true);
    if (pe.finalSolutionCount == 0) {
        console.log("Board is in an invalid state");
        return;
    }

    // remember the probabilities
    xRayPe = pe;

    // identify each discovered mine to help the efficiency processing
    for (let tile of pe.minesFound) {   
        tile.setProbability(0);
        tile.setFoundBomb();
        console.log(tile.asText() + " is a mine");
    }
    console.log("Probability Engine took " + pe.duration + " milliseconds to complete");

    solver.calculateValueProbability(board, 0, pe);
    solver.calculateValueProbability(board, 1, pe);
    solver.calculateValueProbability(board, 2, pe);
    solver.calculateValueProbability(board, 3, pe);
    solver.calculateValueProbability(board, 4, pe);
    solver.calculateValueProbability(board, 5, pe);
    solver.calculateValueProbability(board, 6, pe);
    solver.calculateValueProbability(board, 7, pe);
    solver.calculateValueProbability(board, 8, pe);

    xRayLabel.innerHTML = "Data is fresh";

    canvasLocked = false;
}

async function updateLabel(label, text) {
    label.innerHTML = text;
    await sleep(1);
}

function populateXRayTable(tile) {

    const table = document.getElementById("xRayTable");
    while (table.rows.length > 1) {
        table.deleteRow(-1);
    }

    if (board.getHashValue() == xRayHash && board.uid == xRayBoardUID) {
        xRayLabel.innerHTML = "Data is fresh";
    } else {
        xRayLabel.innerHTML = "Data is stale";
        xRayPanelHeader.innerHTML = XRAY_TITLE
        return;
    }

    if (!tile.isCovered()) {
        return;
    }

    if (xRayPe == null) {
        return;
    }

    xRayPanelHeader.innerHTML = XRAY_TITLE + " " + tile.asText();

    let mineProb;
    if (tile.isSolverFoundBomb()) {
        mineProb = 1;
    } else {
         mineProb = 1 - xRayPe.getProbability(tile);
    }
    if (mineProb != 0) {
        addRowToXRayTable(table, "Mine", mineProb);
    }

    for (let value=0; value < 9; value++) {
        const probability = tile.valueProbability[value]
        if (probability != 0) {
            addRowToXRayTable(table, value, probability)
        }
    
    }

}

function addRowToXRayTable(table, value, probability) {
     const row = table.insertRow();
     addCellToXRayRow(row, value);
     addCellToXRayRow(row, (probability * 100).toFixed(4)  + "%");
     //addCellToXRayRow(row, "");
}

function addCellToXRayRow(row, text) {
     row.insertCell().textContent = text;
}

async function propertiesClose() {
    propertiesPanel.style.display = "none";

    BruteForceGlobal.PRUNE_BF_ANALYSIS = document.getElementById("pruneBruteForce").checked;
    BruteForceGlobal.INCLUDE_DEAD_TOP_TILES = document.getElementById("includeDeadTilesBf").checked;

    SolverGlobal.EARLY_FIFTY_FIFTY_CHECKING = document.getElementById("early5050").checked;
    SolverGlobal.CALCULATE_LONG_TERM_SAFETY = document.getElementById("useLTR").checked;
    SolverGlobal.PRUNE_GUESSES = document.getElementById("pruneGuesses").checked;

    BruteForceGlobal.ANALYSIS_BFDA_THRESHOLD = document.getElementById("bruteForceMaxSolutions").value * 2500;

    ALWAYS_LOCK_MINE_COUNTER = document.getElementById("defaultLockMineCounter").checked;

    SolverGlobal.REUSE_BRUTE_FORCE_ANALYSIS = document.getElementById("reuseBruteForce").checked;

    if (document.getElementById("saveSettings").checked) {
        saveSettings();
    } else {
        localStorage.removeItem("settings");
    }

    await updateHints(true);

}

function propertiesOpen() {

    document.getElementById("saveSettings").checked = (localStorage.getItem("settings") != null);

    document.getElementById("pruneBruteForce").checked = BruteForceGlobal.PRUNE_BF_ANALYSIS;
    document.getElementById("includeDeadTilesBf").checked = BruteForceGlobal.INCLUDE_DEAD_TOP_TILES;

    document.getElementById("early5050").checked = SolverGlobal.EARLY_FIFTY_FIFTY_CHECKING;
    document.getElementById("useLTR").checked = SolverGlobal.CALCULATE_LONG_TERM_SAFETY;
    document.getElementById("pruneGuesses").checked = SolverGlobal.PRUNE_GUESSES;

    let value = Math.round(BruteForceGlobal.ANALYSIS_BFDA_THRESHOLD / 2500);
    if (value < 0) {
        value = 0;
    } else if (value > 8) {
        value = 8;
    }

    document.getElementById("bruteForceMaxSolutions").value = value;

    document.getElementById("defaultLockMineCounter").checked = ALWAYS_LOCK_MINE_COUNTER;

    document.getElementById("reuseBruteForce").checked = SolverGlobal.REUSE_BRUTE_FORCE_ANALYSIS;
 
    propertiesPanel.style.display = "block";
}

const SETTINGS_VERSION = "1";

function saveSettings() {

    const settings = {};

    settings.version = SETTINGS_VERSION;
    settings.pruneBruteForce = BruteForceGlobal.PRUNE_BF_ANALYSIS;
    settings.pruneGuesses = SolverGlobal.PRUNE_GUESSES;
    settings.includeDeadTilesBf = BruteForceGlobal.INCLUDE_DEAD_TOP_TILES;
    settings.early5050 = SolverGlobal.EARLY_FIFTY_FIFTY_CHECKING;
    settings.useLTR = SolverGlobal.CALCULATE_LONG_TERM_SAFETY;

    settings.maxAnalysisBfSolutions = BruteForceGlobal.ANALYSIS_BFDA_THRESHOLD;
    settings.alwaysLockMineCounter = ALWAYS_LOCK_MINE_COUNTER;
    settings.reuseBruteForce = SolverGlobal.REUSE_BRUTE_FORCE_ANALYSIS;
 
    localStorage.setItem("settings", JSON.stringify(settings));

}

function loadSettings() {

    const settingsX = localStorage.getItem("settings");
    if (settingsX == null) {
        console.log("No local settings found");
        return;
    }

    //console.log(settingsX);

    const settings = JSON.parse(settingsX);

    if (settings.pruneBruteForce != null) {
        BruteForceGlobal.PRUNE_BF_ANALYSIS = settings.pruneBruteForce;
    }

    if (settings.pruneGuesses != null) {
        SolverGlobal.PRUNE_GUESSES = settings.pruneGuesses;
    }

    if (settings.includeDeadTilesBf != null) {
        BruteForceGlobal.INCLUDE_DEAD_TOP_TILES = settings.includeDeadTilesBf;
    }

    if (settings.early5050 != null) {
        SolverGlobal.EARLY_FIFTY_FIFTY_CHECKING = settings.early5050;
    }

    if (settings.useLTR != null) {
        SolverGlobal.CALCULATE_LONG_TERM_SAFETY = settings.useLTR;
    }

    if (settings.maxAnalysisBfSolutions != null) {
        BruteForceGlobal.ANALYSIS_BFDA_THRESHOLD = settings.maxAnalysisBfSolutions;
    }

    if (settings.alwaysLockMineCounter != null) {
        ALWAYS_LOCK_MINE_COUNTER = settings.alwaysLockMineCounter;
    }

    if (settings.reuseBruteForce != null) {
        SolverGlobal.REUSE_BRUTE_FORCE_ANALYSIS = settings.reuseBruteForce;
    }
}

function changeBruteForceMaxSolutions() {
    //BruteForceGlobal.ANALYSIS_BFDA_THRESHOLD = document.getElementById("bruteForceMaxSolutions").value * 2500;
}

// pop up a file save dialogue to store the layout as MBF format
async function saveMBF(e) {

    // if we are in analysis mode then create the url, otherwise the url was created when the game was generated
    let mbf;
    let okay = true;

    if (analysisMode) {
        if (board == null) {
            console.log("No Board defined, unable to generate MBF");
            okay = false;
        }

        if (board.bombs_left != 0) {
            showMessage("Mines left must be zero in order to download the board from Analysis mode.");
            okay = false;
        }

        mbf = board.getFormatMBF();

        if (mbf == null) {
            console.log("Null data returned from getFormatMBF()");
            okay = false;
        }

    } else {
        mbf = getMbfData(board.id);   // this function is in MinesweeperGame.js
        if (mbf == null) {
            showMessage("No game data available to convert to an MBF file");
            okay = false;
        }
    }

    // if an error was found, prevent the download and exit
    if (!okay) {
        e.preventDefault();
        return false;
    }

    let filename;
    if (analysisMode) {
        filename = "JSM_" + new Date().toISOString() + ".mbf";
    } else {
        filename = "JSM_Seed_" + board.seed + ".mbf";
    }

    const data = mbf;

    // if the file picker isn't available then do a download
    if (!filePickerAvailable) {
 
        console.log("Doing a file download...");

        // file picker failed try as a download
        const blob = new Blob([data], { type: 'application/octet-stream' })

        const url = URL.createObjectURL(blob);

        console.log(url);

        downloadMBF.href = url;  // Set the url ready to be downloaded

        // give it 10 seconds then revoke the url
        setTimeout(function () { console.log("Revoked " + url); URL.revokeObjectURL(url) }, 10000, url);

        downloadMBF.download = filename;

        return true;
    }

    // if we're using the file picker then prevent the download
    e.preventDefault();

    const options = {
        excludeAcceptAllOption: true,
        suggestedName: filename,
        startIn: 'documents',
        types: [
            {
                description: 'Minesweeper board format',
                accept: {
                    'application/blob': ['.mbf'],
                },
            },
        ],
    };

    if (lastFileHandle != null) {
        options.startIn = lastFileHandle;
    }

    try {

        const fileHandle = await window.showSaveFilePicker(options);

        const writable = await fileHandle.createWritable();
        await writable.write(data);
        await writable.close();

        lastFileHandle = fileHandle;

    } catch (err) {
        console.log("Save file picker exception: " + err.message);

    }

}


// pop up a file save dialogue to store the board details
async function savePosition(e) {

    let filename;
    if (analysisMode) {
        filename = "JSM_" + new Date().toISOString() + ".mine";
    } else {
        filename = "JSM_Seed_" + board.seed + ".mine";
    }
 
    const data = board.getPositionData()

    // if the file picker isn't available then do a download
    if (!filePickerAvailable) {

        console.log("Doing a file download...");

        // file picker failed try as a download
        const blob = new Blob([data], { type: 'text/html' })

        const url = URL.createObjectURL(blob);

        console.log(url);

        downloadPosition.href = url;  // Set the url ready to be downloaded

        // give it 10 seconds then revoke the url
        setTimeout(function () { console.log("Revoked " + url); URL.revokeObjectURL(url) }, 10000, url);

        downloadPosition.download = filename;

        return true;
    }

    // if we're using the file picker then prevent the download
    e.preventDefault();

    const options = {
        excludeAcceptAllOption: true,
        suggestedName: filename,
        startIn: 'documents',
        types: [
            {
                description: 'Minesweeper board',
                accept: {
                    'text/plain': ['.mine'],
                },
            },
        ],
    };

    if (lastFileHandle != null) {
        options.startIn = lastFileHandle;
    }

    try {
        const fileHandle = await window.showSaveFilePicker(options);

        const writable = await fileHandle.createWritable();
        await writable.write(data);
        await writable.close();

        lastFileHandle = fileHandle;

    } catch(err) {
        console.log("Save file picker exception: " + err.message);
    }

}


async function switchToAnalysis(doAnalysis) {

    // can't switch modes while the solver is working
    if (canvasLocked) {
        return;
    }

     if (doAnalysis) {
         document.getElementById("play0").style.display = "none";
         document.getElementById("play1").style.display = "none";
         document.getElementById("analysis0").style.display = "block";
         document.getElementById("analysis1").style.display = "block";
         document.getElementById("repeatGame").style.display = "none";
         document.getElementById("NewGame").innerHTML = "Reset board";

         document.getElementById("selectAnalyser").className = "selected";
         document.getElementById("selectPlayer").className = "";
         
         copyToPlayerButton.className = "";

     } else {
         document.getElementById("play0").style.display = "";
         document.getElementById("play1").style.display = "";
         document.getElementById("analysis0").style.display = "none";
         document.getElementById("analysis1").style.display = "none";
         document.getElementById("repeatGame").style.display = "";
         document.getElementById("NewGame").innerHTML = "New game";

         document.getElementById("selectAnalyser").className = "";
         document.getElementById("selectPlayer").className = "selected";

         copyToPlayerButton.className = "hidden";
    }

    showExportButtons(false);

    if (doAnalysis) {
        gameBoard = board;
        board = analysisBoard;

        //showDownloadLink(true, "")  // display the hyperlink

        switchButton.innerHTML = "Switch to Player";
    } else {
        analysisBoard = board;
        board = gameBoard;

        if (exportParms != null) {
            showExportButtons(true);
        }

        switchButton.innerHTML = "Switch to Analyser";
    }

    analysisMode = doAnalysis;

    setPageTitle();

    await changeTileSize(true);

    updateMineCount(board.bombs_left);  // reset the mine count

    previousBoardHash = 0; // reset the board hash, so it gets recalculated
}

function setPageTitle() {

    if (analysisMode) {
        if (replayMode) {
            title.innerHTML = "Minesweeper replay";  // change the title
        } else {
            title.innerHTML = "Minesweeper analyser";  // change the title
        }

    } else {
        title.innerHTML = "Minesweeper player"; // change the title
    }

    document.title = title.innerHTML;
}

// render an array of tiles to the canvas
function renderHints(drawHints, drawOverlay) {

    if (drawOverlay == null) {
        drawOverlay = (docOverlay.value != "none")
    }

    ctxHints.clearRect(0, 0, canvasHints.width, canvasHints.height);
    // ctxHints.reset(); // this is broken on Safari

    let bestHint = null;

    if (drawHints) {
        let firstGuess = 0;  // used to identify the first (best) guess, subsequent guesses are just for info 
        for (const hint of board.nextMoves) {

            // mark that the tile is one of the next moves
            const tile = board.getTileXY(hint.x, hint.y);
            tile.isNextMove = true;

            if (hint.action == ACTION_CHORD) {
                ctxHints.fillStyle = Palette.SAFE;
                firstGuess = 2;

            } else if (hint.prob == 0) {   // mine
                ctxHints.fillStyle = Palette.MINE;

            } else if (hint.prob == 1) {  // safe
                ctxHints.fillStyle = Palette.SAFE;
                firstGuess = 2;

            } else {  //uncertain
                if (firstGuess == 0) {
                    if (hint.dead) {
                        ctxHints.fillStyle = "black";
                    } else {
                        ctxHints.fillStyle = Palette.GUESS;
                    }

                    firstGuess = 1;
                } else {
                    ctxHints.fillStyle = "blue";
                }
            }

            ctxHints.globalAlpha = 0.5;

            //console.log("Hint X=" + hint.x + " Y=" + hint.y);
            ctxHints.fillRect(hint.x * TILE_SIZE, hint.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            if (firstGuess == 1) {
                bestHint = hint;

                ctxHints.fillStyle = Palette.SAFE;
                //ctxHints.fillRect((hint.x + 0.25) * TILE_SIZE, (hint.y + 0.25) * TILE_SIZE, 0.5 * TILE_SIZE, 0.5 * TILE_SIZE);
                ctxHints.fillRect((hint.x + 0.2) * TILE_SIZE, (hint.y + 0.2) * TILE_SIZE, 0.6 * TILE_SIZE, 0.6 * TILE_SIZE);
                firstGuess = 2;
            }

        }

        // show the hints if wanted
        if (showHintsCheckBox.checked) {

            // Show the safe tiles which aren't considered the next moves
            ctxHints.globalAlpha = 0.7;
            for (let safeTile of board.safeTiles) {
                if (!safeTile.isNextMove && safeTile.isCovered()) {
                    ctxHints.fillStyle = Palette.SAFE;
                    ctxHints.fillRect((safeTile.x + 0.35) * TILE_SIZE, (safeTile.y + 0.35) * TILE_SIZE, 0.3 * TILE_SIZE, 0.3 * TILE_SIZE);
                }
            }

            // Show the flags which aren't considered the next moves
            ctxHints.globalAlpha = 0.7;
            for (let flagTile of board.unflaggedMines) {
                if (!flagTile.isNextMove && !flagTile.isFlagged() && !flagTile.isBomb()) {  // when the game is won or lost the flags and bombs are place on the display elsewhere
                    ctxHints.fillStyle = Palette.MINE;
                    ctxHints.fillRect((flagTile.x + 0.35) * TILE_SIZE, (flagTile.y + 0.35) * TILE_SIZE, 0.3 * TILE_SIZE, 0.3 * TILE_SIZE);
                }
            }

            // Show the tiles which were considered for the next moves
            ctxHints.globalAlpha = 0.5;
            for (let consideredTile of board.considered) {
                if (!consideredTile.isNextMove && !consideredTile.isFlagged() && !consideredTile.isBomb()) {  // when the game is won or lost the flags and bombs are place on the display elsewhere
                    ctxHints.fillStyle = Palette.GUESS;
                    ctxHints.fillRect(consideredTile.x * TILE_SIZE, consideredTile.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
                }
            }

            // Show the dead tiles which aren't considered the next moves
            ctxHints.globalAlpha = 0.4;
            for (let deadTile of board.deadTiles) {
                if (!deadTile.isNextMove && !deadTile.isFlagged() && !deadTile.isBomb()) {  // when the game is won or lost the flags and bombs are place on the display elsewhere
                    ctxHints.fillStyle = "black";
                    ctxHints.fillRect(deadTile.x * TILE_SIZE, deadTile.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
                }
            }
        }
    }

    if (bestHint != null && !drawOverlay) {
        renderBorder([bestHint], false);
    }

    // put percentage over the tile 
    if (drawOverlay) {

        const fontSize = Math.max(6, Math.floor(TILE_SIZE * 0.6));
        let font = fontSize + "px serif";
        ctxHints.font = fontSize + "px serif";

        // when we aren't showing hints, or the option is turned off then show tuiles which are mines or safe
        const doShowCertainties = !drawHints || !showHintsCheckBox.checked;

        ctxHints.globalAlpha = 1;
        ctxHints.fillStyle = "black";
        for (let tile of board.tiles) {
            if (tile.getHasHint() && tile.isCovered() && !tile.isFlagged() && tile.probability != null) {
                if (doShowCertainties && !tile.isNextMove || (tile.probability != 1 && tile.probability != 0)) {  // show the percentage unless we've already colour coded it

                    let value;
                    if (docOverlay.value == "safety") {
                        value = tile.probability * 100;
                    } else if (docOverlay.value == "mine") {
                        value = (1 - tile.probability) * 100;
                    } else {
                        value = tile.zeroProbability * 100;
                    }

                    let value1;
                    if (value > 0 && value <= 0.1) {
                        value1 = "0.1";
                    } else if (value > 0.1 && value < 9.95) {
                        value1 = value.toFixed(1);
                        //value1 = "1";
                    } else if (value > 99 && value < 100) {
                        value1 = "99";
                    } else {
                        value1 = value.toFixed(0);
                    }

                    const offsetX = (TILE_SIZE - ctxHints.measureText(value1).width) / 2;

                    if (bestHint != null && bestHint.x == tile.x && bestHint.y == tile.y) {
                        ctxHints.font = "bold " + font;
                    } else {
                        ctxHints.font = font;
                    }

                    ctxHints.fillText(value1, tile.x * TILE_SIZE + offsetX, (tile.y + 0.7) * TILE_SIZE, TILE_SIZE);

                }
            }
        }
    }

}

// render an array of tiles to the canvas
function renderBorder(hints, flag) {

    //console.log(hints.length + " hints to render");

     for (let i = 0; i < hints.length; i++) {

         const hint = hints[i];

         ctxHints.globalAlpha = 0.7;
         ctxHints.lineWidth = 6;

         if (flag) {
             ctxHints.strokeStyle = "red";
         } else {
             ctxHints.strokeStyle = "black";
         }
 
         ctxHints.strokeRect(hint.x * TILE_SIZE, hint.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
 
    }

}

// render an array of tiles to the canvas
function renderTiles(tiles) {

    //console.log(tiles.length + " tiles to render");

    for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        let tileType = HIDDEN;

        if (tile.analysisBomb) {
            tileType = BOMB;
        
        } else if (tile.isBomb()) {
            if (tile.exploded) {
                tileType = EXPLODED;
            } else {
                tileType = BOMB;
            }
 
        } else if (tile.isFlagged()) {
            if (tile.isBomb() == null || tile.isBomb()) {  // isBomb() is null when the game hasn't finished
                tileType = FLAGGED;
            } else {
                tileType = FLAGGED_WRONG;
            }

        } else if (tile.isSkull()) {
            //console.log("Render skull at " + tile.asText());
            tileType = SKULL;

        } else if (tile.isCovered()) {
            if (tile.is_start) {
                tileType = START;
            } else {
                tileType = HIDDEN;
            }

        } else {
            tileType = tile.getValue();
            if (!analysisMode && reductionCheckBox.checked) {
                tileType -= board.adjacentFlagsPlaced(tile);
                if (tileType < 0) {
                    tileType += images.length;
                }
            }
        }
        draw(tile.x, tile.y, tileType);
    }


}

function updateMineCount(minesLeft) {

    let work = Math.abs(minesLeft);
    const digits = getDigitCount(minesLeft);

    let position = digits - 1;

    docMinesLeft.width = DIGIT_WIDTH * digits;

    for (let i = 0; i < DIGITS; i++) {

        if (minesLeft < 0 && i == DIGITS - digits) {
            ctxBombsLeft.drawImage(led_images[MINUS], DIGIT_WIDTH * position + 2, 2, DIGIT_WIDTH - 4, DIGIT_HEIGHT - 4);
        } else {
            const digit = work % 10;
            work = (work - digit) / 10;

            ctxBombsLeft.drawImage(led_images[digit], DIGIT_WIDTH * position + 2, 2, DIGIT_WIDTH - 4, DIGIT_HEIGHT - 4);
        }

        position--;
    }

}

function getDigitCount(mines) {

    let digits;
    if (mines < 1000) {
        digits = 3;
    } else if (mines < 10000) {
        digits = 4;
    } else {
        digits = 5;
    }

    return digits;
}

// display or hide the download link 
function showDownloadLink(show, url) {
    console.log("Obsolete method 'showDownloadLink' called");

}

async function bulkRun(runSeed, size, modern) {

    const options = {};
    options.playStyle = PLAY_STYLE_NOFLAGS;
    options.verbose = false;
    options.advancedGuessing = true;
    options.fullProbability = true;
    options.hardcore = false;
    options.guessPruning = true;

    const startTime = Date.now();

    let played = 0;
    let won = 0;

    const rng = JSF(runSeed);  // create an RNG based on the seed

    let startIndex;
    let gameType;
    if (modern) {
        startIndex = 93;
        gameType = "zero"
    } else {
        startIndex = 0;
        gameType = "safe"
    }

    while (played < size) {

        played++;

        const gameSeed = Math.round(rng() * Number.MAX_SAFE_INTEGER);

        const game = new ServerGame(0, 30, 16, 99, startIndex, gameSeed, gameType);

        const board = new Board(0, 30, 16, 99, gameSeed, gameType);

        let tile = game.getTile(startIndex);

        let revealedTiles = game.clickTile(tile);
        applyResults(board, revealedTiles);  // this is in MinesweeperGame.js

        let loopCheck = 0;
        while (revealedTiles.header.status == IN_PLAY) {

            loopCheck++;

            if (loopCheck > 10000) {
                break;
            }

            const reply = await solver(board, options);  // look for solutions

            const actions = reply.actions;

            for (let i = 0; i < actions.length; i++) {

                const action = actions[i];

                if (action.action == ACTION_CHORD) {
                    console.log("Got a chord request!");

                } else if (action.action == ACTION_FLAG) {   // zero safe probability == mine
                    console.log("Got a flag request!");

                } else {   // otherwise we're trying to clear

                    if (i == 0 || action.prob == 1) {

                        if (action.prob == 0) {
                            console.error("Seed: " + gameSeed + " CLEAR request received with zero safety!")
                        }

                        tile = game.getTile(board.xy_to_index(action.x, action.y));

                        revealedTiles = game.clickTile(tile);

                        if (revealedTiles.header.status != IN_PLAY) {  // if won or lost nothing more to do
                            break;
                        }

                        applyResults(board, revealedTiles);
                    }

                    if (action.prob != 1) {  // do no more actions after a guess
                    	break;
                    }
                }
            }

        }

        if (revealedTiles.header.status == WON) {
            won++;
        }

        const winRate = won / played;
        const winPercentage =  (winRate * 100).toFixed(2);
        const err = Math.sqrt(winRate * (1 - winRate) / played) * 1.9599;
        const errPercentage = (err * 100).toFixed(2);

        console.log("Seed " + gameSeed + " result " + revealedTiles.header.status + ", Total won " + won + "/" + played + " (" + winPercentage + "% +/- " + errPercentage + "%)");

    }

    console.log("Bulk run finished in " + (Date.now() - startTime) + " milliseconds")
}

async function bulkRunNFEfficiency(runSeed, size, width, height, mines) {

    const options = {};
    options.playStyle = PLAY_STYLE_NOFLAGS_EFFICIENCY;
    options.verbose = false;
    options.advancedGuessing = true;
    options.fullProbability = true;
    options.hardcore = false;

    const startTime = Date.now();

    let played = 0;
    let won = 0;
    let won100 = 0;

    const rng = JSF(runSeed);  // create an RNG based on the seed

    let topLeft = 0;
    let topRight = width - 1;
    let bottomLeft = width * (height - 1);
    let bottomRight = width * height - 1;

    let gameType = "safe";

    let startStrategy;
    //startStrategy = [topLeft, topRight, bottomLeft, bottomRight];
    startStrategy = [topLeft];

    while (played < size) {

        played++;

        const gameSeed = Math.round(rng() * Number.MAX_SAFE_INTEGER);

        const game = new ServerGame(0, width, height, mines, startStrategy[0], gameSeed, gameType);

        const board = new Board(0, width, height, mines, gameSeed, gameType);

        // play the opening strategy
        let revealedTiles;
        for (let index of startStrategy) {
            let tile = game.getTile(index);
            revealedTiles = game.clickTile(tile);
            applyResults(board, revealedTiles);  // this is in MinesweeperGame.js

            if (revealedTiles.header.status != IN_PLAY) {  // if won or lost nothing more to do
                break;
            }
        }

        let loopCheck = 0;
        while (revealedTiles.header.status == IN_PLAY) {

            loopCheck++;

            if (loopCheck > 10000) {
                break;
            }

            const reply = await solver(board, options);  // look for solutions

            const actions = reply.actions;

            for (let i = 0; i < actions.length; i++) {

                const action = actions[i];

                if (action.action == ACTION_CHORD) {
                    console.log("Got a chord request!");

                } else if (action.action == ACTION_FLAG) {   // zero safe probability == mine
                    console.log("Got a flag request!");

                } else {   // otherwise we're trying to clear

                    if (i == 0 || action.prob == 1) {

                        if (action.prob == 0) {
                            console.error("Seed: " + gameSeed + " CLEAR request received with zero safety!")
                        }

                        let tile = game.getTile(board.xy_to_index(action.x, action.y));

                        revealedTiles = game.clickTile(tile);
                        //console.log(action.asText() + " clicked");

                        if (revealedTiles.header.status != IN_PLAY) {  // if won or lost nothing more to do
                            break;
                        }

                        applyResults(board, revealedTiles);
                    }

                    if (action.prob != 1) {  // do no more actions after a guess
                        break;
                    }
                }
            }

        }

        if (revealedTiles.header.status == WON) {
            won++;

            const value3BV = game.value3BV;
            const actionsMade = game.actions;
            console.log("Seed " + gameSeed + " won ==> 3bv " + game.value3BV + ", actions " + game.actions);
            if (actionsMade == value3BV) {
                won100++;
            }
        }

        if (played % 50 == 0) {
            const winRate = won / played;
            const winPercentage = (winRate * 100).toFixed(2);
            const err = Math.sqrt(winRate * (1 - winRate) / played) * 1.9599;
            const errPercentage = (err * 100).toFixed(2);

            console.log("Seed " + gameSeed + " result " + revealedTiles.header.status + ", Total won " + won + "/" + played + " (" + winPercentage + "% +/- " + errPercentage + "%)");
            console.log("Seed " + gameSeed + " result " + revealedTiles.header.status + ", Total won 100% " + won100 + "/" + played);
        }
    }

    resultLine(won, played, "Total won");
    resultLine(won100, played, "Total won 100%");

    console.log("Bulk run finished in " + (Date.now() - startTime) + " milliseconds")
}

function resultLine(wins, played, text) {
    const winRate = wins / played;
    const winPercentage = (winRate * 100).toFixed(2);
    const err = Math.sqrt(winRate * (1 - winRate) / played) * 1.9599;
    const errPercentage = (err * 100).toFixed(2);
    console.log(text + " " + wins + "/" + played + " (" + winPercentage + "% +/- " + errPercentage + "%)");
}

async function playAgain() {

    // let the server know the game is over
    if (board != null && !analysisMode) {
        callKillGame(board.getID());

        const game = getGame(board.getID());
        const startIndex = game.startIndex;
        const mbf = getMbfData(board.getID());
        const view = new Uint8Array(mbf);

        console.log(...view);

        const reply = createGameFromMFB(view, startIndex);  // this function is in MinesweeperGame.js

        const id = reply.id;

        board = new Board(id, board.width, board.height, board.num_bombs, board.seed, board.gameType);

        document.getElementById("canvas").style.cursor = "default";
        canvasLocked = false;  // just in case it was still locked (after an error for example)

        const tile = board.getTile(startIndex);
        tile.is_start = true;

        await changeTileSize(true);

        updateMineCount(board.num_bombs);

        placeAnalysisQuery();

        showMessage("Replay game requested");
        document.getElementById("newGameSmiley").src = 'resources/images/face.svg';

        if (!analysisMode && (autoPlayCheckBox.checked || docHardcore.checked)) {
            await startSolver();
        }
    } else {
        showMessage("No game to replay");
    }

}

// take a .mine format string and try to create a MBF format from it
/*
function StringToMBF(data) {

    const lines = data.split("\n");
    const size = lines[0].split("x");

    if (size.length != 3) {
        console.log("Header line is invalid: " + lines[0]);
        return null;
    }

    const width = parseInt(size[0]);
    const height = parseInt(size[1]);
    const mines = parseInt(size[2]);

    console.log("width " + width + " height " + height + " mines " + mines);

    if (width < 1 || height < 1 || mines < 1) {
        console.log("Invalid dimensions for game");
        return null;
    }

    if (lines.length < height + 1) {
        console.log("Insufficient lines to hold the data: " + lines.length);
        return null;
    }

    if (width > 255 || height > 255) {
        console.log("Board too large to convert to MBF format");
        return null;
    }

    const length = 4 + 2 * mines;

    const mbf = new ArrayBuffer(length);
    const mbfView = new Uint8Array(mbf);

    mbfView[0] = width;
    mbfView[1] = height;

    mbfView[2] = Math.floor(mines / 256);
    mbfView[3] = mines % 256;

    let minesFound = 0;
    let index = 4;

    for (let y = 0; y < height; y++) {
        const line = lines[y + 1];
        console.log(line);
        for (let x = 0; x < width; x++) {

            const char = line.charAt(x);

            if (char == "F" || char == "M" || char == "?") {
                minesFound++;
                if (index < length) {
                    mbfView[index++] = x;
                    mbfView[index++] = y;
                }
            }
        }
    }
    if (minesFound != mines) {
        console.log("Board has incorrect number of mines. board=" + mines + ", found=" + minesFound);
        return null;
    }

    console.log(...mbfView);

    return mbf;

}
*/


// take a .mine format string and try to create an Array format from it:  Width, Height, Mines, Mine.x, mine.y, ...
function stringToArray(data) {

    const lines = data.split("\n");
    const size = lines[0].split("x");

    if (size.length != 3) {
        console.log("Header line is invalid: " + lines[0]);
        return null;
    }

    const width = parseInt(size[0]);
    const height = parseInt(size[1]);
    const mineCount = parseInt(size[2]);

    console.log("width " + width + " height " + height + " mines " + mineCount);

    if (width < 1 || height < 1 || mineCount < 1) {
        console.log("Invalid dimensions for game");
        return null;
    }

    if (lines.length < height + 1) {
        console.log("Insufficient lines to hold the data: " + lines.length);
        return null;
    }

    let mines = [];
    let flags = [];
    let revealed = [];

    mines.push(width);
    mines.push(height);
    mines.push(mineCount);

    let minesFound = 0;
 
    for (let y = 0; y < height; y++) {
        const line = lines[y + 1];
        console.log(line);
        for (let x = 0; x < width; x++) {

            const char = line.charAt(x);

            if (char == "F") {
                flags.push(x);
                flags.push(y);
            }

            if (char == "F" || char == "M" || char == "?") {
                minesFound++;
                mines.push(x);
                mines.push(y);

            } else if (char != "H") {
                revealed.push(x);
                revealed.push(y);
                if (char == "0") {
                    revealed.push(0);
                } else if (char == "1") {
                    revealed.push(1);
                } else if (char == "2") {
                    revealed.push(2);
                } else if (char == "3") {
                    revealed.push(3);
                } else if (char == "4") {
                    revealed.push(4);
                } else if (char == "5") {
                    revealed.push(5);
                } else if (char == "6") {
                    revealed.push(6);
                } else if (char == "7") {
                    revealed.push(7);
                } else if (char == "8") {
                    revealed.push(8);
                } else {
                    console.log("Unexpected value for revealed file at (" + x + "," + y + ") : " + char);
                    return null;
                }
            } 
        }
    }
    if (minesFound != mineCount) {
        console.log("Board has incorrect number of mines. board=" + mineCount + ", found=" + minesFound);
        return null;
    }

    console.log(mines);
    console.log(flags);
    console.log(revealed);

    return [ mines, flags, revealed ];

}

async function newGameFromBlob(blob) {
    const mbf = await blob.arrayBuffer();
    await newGameFromMBF(mbf);
    showMessage("Game " + board.width + "x" + board.height + "/" + board.num_bombs + " created from MBF file " + blob.name);
}

async function newGameFromMBF(mbf) {

    const view = new Uint8Array(mbf);

    console.log(...view);

    // let the server know the game is over
    if (board != null) {
        callKillGame(board.getID());
    }

    const width = view[0];
    const height = view[1];
    const mines = view[2] * 256 + view[3];

    const reply = createGameFromMFB(view, 0);  // this function is in MinesweeperGame.js

    const id = reply.id;

    let gameType;
    if (gameTypeZero.checked) {
        gameType = "zero";
    } else {
        gameType = "safe";
    }

    board = new Board(id, width, height, mines, "", gameType);

    setPageTitle();

    document.getElementById("canvas").style.cursor = "default";
    canvasLocked = false;  // just in case it was still locked (after an error for example)

    await changeTileSize(true);

    //showDownloadLink(false, ""); // remove the download link

    updateMineCount(board.num_bombs);

    //showMessage("Game "  + width + "x" + height + "/" + mines + " created from MBF file");
    document.getElementById("newGameSmiley").src = 'resources/images/face.svg';
 
    if (!analysisMode && autoPlayCheckBox.checked && acceptGuessesCheckBox.checked) {
        await startSolver();
    }
 
}

async function newGameFromArray(arrays) {

    // let the server know the game is over
    if (board != null) {
        callKillGame(board.getID());
    }

    const mines = arrays[0];
    const flags = arrays[1];
    const revealed = arrays[2];

    const width = mines[0];
    const height = mines[1];
    const mineCount = mines[2];

    //const reply = createGameFromArray(mines, 0);  // this function is in MinesweeperGame.js

    const reply = createGameFromPosition(mines, revealed, flags, 0);  // this function is in MinesweeperGame.js

    const id = reply.id;

    let gameType;
    if (gameTypeZero.checked) {
        gameType = "zero";
    } else {
        gameType = "safe";
    }

    board = new Board(id, width, height, mineCount, "", gameType);
    gameBoard = board;

    let index = 0;

    // set the tiles in the board to be flagged
    while (index < flags.length) {

        const x = flags[index];
        const y = flags[index + 1];
        const tile = board.getTileXY(x, y);

        tile.toggleFlag();
        board.bombs_left--;

        index = index + 2;
    }

    // set the tiles in the board to be revealed
    index = 0;
    while (index < revealed.length) {

        const x = revealed[index];
        const y = revealed[index + 1];
        const tile = board.getTileXY(x, y);

        tile.setValue(revealed[index + 2]);  

        index = index + 3;
    }

    if (revealed.length > 0) {
        board.setStarted();
    }

    setPageTitle();

    document.getElementById("canvas").style.cursor = "default";
    canvasLocked = false;  // just in case it was still locked (after an error for example)

    // remove the efficiency export buttons
    exportParms = null;
    showExportButtons(false);  // efficiency export buttons

    await changeTileSize(true);

    updateMineCount(board.bombs_left);

    //showMessage("Game "  + width + "x" + height + "/" + mines + " created from MBF file");
    document.getElementById("newGameSmiley").src = 'resources/images/face.svg';

    if (!analysisMode && autoPlayCheckBox.checked && acceptGuessesCheckBox.checked) {
        await startSolver();
    }

}

async function newBoardFromBlob(blob) {
    const mbf = await blob.arrayBuffer();
    await newBoardFromMBF(mbf);
    showMessage("Board " + board.width + "x" + board.height + "/" + board.num_bombs + " created from MBF file " + blob.name);
}

async function newBoardFromMBF(mbf) {

    const view = new Uint8Array(mbf);

    console.log(...view);

    const width = view[0];
    const height = view[1];
    const mines = view[2] * 256 + view[3];

    const zeroBoard = document.getElementById('buildZero').checked;

    const newBoard = new Board(1, width, height, mines, "", "safe");
    if (zeroBoard) {
        newBoard.setAllZero();
    }

    let index = 4;

    // set the tiles in the mbf to mines
    while (index < view.length) {
        const x = view[index];
        const y = view[index + 1];

        const tile = newBoard.getTileXY(x, y);

        //console.log("Adding flag at " + tile.asText());
        tile.toggleFlag();
        newBoard.bombs_left--;

        for (let adjTile of newBoard.getAdjacent(tile)) {
            adjTile.setValueOnly(adjTile.getValue() + 1);
        }

        index = index + 2;
    }

    // switch to the board
    board = newBoard;

    document.getElementById("canvas").style.cursor = "default";
    canvasLocked = false;  // just in case it was still locked (after an error for example)

    // this redraws the board
    await changeTileSize(false);

    updateMineCount(board.bombs_left);

    replayMode = false;
    replayData = null;

    setPageTitle();

    lockMineCount.checked = true;
    buildMode.checked = false;

    document.getElementById("newGameSmiley").src = 'resources/images/face.svg';

    if (!analysisMode && autoPlayCheckBox.checked && acceptGuessesCheckBox.checked) {
        await startSolver();
    }

}

async function newBoardFromFile(file) {

    const fr = new FileReader();

    fr.onloadend = async function (e) {

        if (analysisMode) {
            await newBoardFromString(e.target.result, false, true);
            showMessage("Position loaded from file " + file.name);
        } else {
            const arrays = stringToArray(e.target.result);
            if (arrays == null) {
                showMessage("File " + file.name + " doesn't contain data for a whole board");
                return;
            } else {
                newGameFromArray(arrays);
                showMessage("Game " + board.width + "x" + board.height + "/" + board.num_bombs + " created from mine positions extracted from file " + file.name);
            }
        }

        checkBoard();

    };

    fr.readAsText(file);

}

async function newBoardFromString(data, inflate, analyse) {

    if (inflate == null) {
        inflate = false;
    }

    const lines = data.split("\n");
    const size = lines[0].split("x");

    if (size.length != 3) {
        console.log("Header line is invalid: " + lines[0]);
        return;
    }

    const width = parseInt(size[0]);
    const height = parseInt(size[1]);
    const mines = parseInt(size[2]);

    console.log("width " + width + " height " + height + " mines " + mines);

    if (width < 1 || height < 1 || mines < 0) {
        console.log("Invalid dimensions for game");
        return;
    }

    if (lines.length < height + 1) {
        console.log("Insufficient lines to hold the data: " + lines.length);
        return;
    }

    const newBoard = new Board(1, width, height, mines, "", "safe");

    for (let y = 0; y < height; y++) {
        const line = lines[y + 1];
        console.log(line);
        for (let x = 0; x < width; x++) {

            const char = line.charAt(x);
            const tile = newBoard.getTileXY(x, y);

            if (char == "F") {
                tile.toggleFlag();
                newBoard.bombs_left--;
                tile.inflate = true;
            } else if (char == "M") {
                tile.toggleFlag();
                tile.analysisBomb = true;
                newBoard.bombs_left--;
                tile.inflate = false;
            } else if (char == "0") {
                tile.setValue(0);
            } else if (char == "1") {
                tile.setValue(1);
            } else if (char == "2") {
                tile.setValue(2);
            } else if (char == "3") {
                tile.setValue(3);
            } else if (char == "4") {
                tile.setValue(4);
            } else if (char == "5") {
                tile.setValue(5);
            } else if (char == "6") {
                tile.setValue(6);
            } else if (char == "7") {
                tile.setValue(7);
            } else if (char == "8") {
                tile.setValue(8);
            } else if (char == "I") {  // hidden but needs inflating, part of the compression of NF games
                tile.setCovered(true);
                tile.setFoundBomb();
                tile.inflate = true;
            } else if (char == "O") {  // a flag which doesn't need inflating
                tile.toggleFlag();
                newBoard.bombs_left--;
            } else {
                tile.setCovered(true);
            }
        }
    }

    // if the data needs inflating then for each flag increase the adjacent tiles value by 1
    if (inflate) {
        for (let tile of newBoard.tiles) {
            if (tile.inflate) {
                const adjTiles = newBoard.getAdjacent(tile);
                for (let i = 0; i < adjTiles.length; i++) {
                    const adjTile = adjTiles[i];
                    if (!adjTile.isCovered()) {  // inflate tiles which aren't flags
                        let value = adjTile.getValue() + 1;
                        adjTile.setValueOnly(value);
                    }
                }

            }
        }
    }

    // switch to the board
    board = newBoard;

    document.getElementById("canvas").style.cursor = "default";
    canvasLocked = false;  // just in case it was still locked (after an error for example)

    // this redraws the board
    await changeTileSize(analyse);

    updateMineCount(board.bombs_left);

    replayMode = false;
    replayData = null;

    setPageTitle();

    lockMineCount.checked = true;
    buildMode.checked = false;

    document.getElementById("newGameSmiley").src = 'resources/images/face.svg';

    if (!analysisMode && autoPlayCheckBox.checked && acceptGuessesCheckBox.checked) {
        await startSolver();
    }

}

// load replay data into the system
function loadReplayData(file) {

    if (!analysisMode) {
        showMessage("Switch to analysis mode before loading the replay");
        return;
    }

    const fr = new FileReader();

    fr.onloadend = async function (e) {

        replayData = JSON.parse(e.target.result);
        replayStep = 0;
        replayMode = true;
        replayData.breaks = Array(replayData.replay.length);
        replayData.breaks.fill(false);

        showMessage("Replay for " + replayData.header.width + "x" + replayData.header.height + "/" + replayData.header.mines + " loaded from " + file.name);

        const newBoard = new Board(1, replayData.header.width, replayData.header.height, replayData.header.mines, "", "safe");

        // switch to the board
        board = newBoard;

        setPageTitle();

        // this redraws the board
        await changeTileSize(true);

        updateMineCount(board.bombs_left);

        // enable the analysis button - it might have been previous in an invalid layout
        analysisButton.disabled = false;

    };

    fr.readAsText(file);

}

async function newGame(width, height, mines, seed, analyse) {

    console.log("New game requested: Width=" + width + " Height=" + height + " Mines=" + mines + " Seed=" + seed);

    // let the server know the game is over
    if (board != null) {
        callKillGame(board.getID());
    }

    // this is a message to the server or local
    let reply;
    if (PLAY_CLIENT_SIDE) {
        reply = getNextGameID();
    } else {
        const json_data = await fetch("/requestID");
        reply = await json_data.json();
    }

    console.log("<== " + JSON.stringify(reply));
    const id = reply.id;

    let gameType;
    if (gameTypeZero.checked) {
        gameType = "zero";
    } else {
        gameType = "safe";
    }

    if (analysisMode) {
        lockMineCount.checked = !document.getElementById('buildZero').checked;  // lock the mine count or not
        buildMode.checked = !lockMineCount.checked;
        if (ALWAYS_LOCK_MINE_COUNTER) {
            lockMineCount.checked = true;
        }
    }

    let drawTile = HIDDEN;
    if (analysisMode) {
        replayMode = false;
        replayData = null;

        if (document.getElementById('buildZero').checked) {
            board = new Board(id, width, height, 0, seed, gameType);
            board.setAllZero();
            drawTile = 0;
        } else {
            board = new Board(id, width, height, mines, seed, gameType);
        }

    } else {
        exportParms = null;
        board = new Board(id, width, height, mines, seed, gameType);
    }
    
    // no longer valid to export the board
    showExportButtons(false);

    document.getElementById("canvas").style.cursor = "default";
    canvasLocked = false;  // just in case it was still locked (after an error for example)

    await changeTileSize(analyse);

    updateMineCount(board.num_bombs);

    setPageTitle();

    // store the board size in the url
    const boardSize = width + "x" + height + "x" + mines;
    setURLParms("board", boardSize);

    placeAnalysisQuery();

    showMessage("New game requested with width " + width + ", height " + height + " and " + mines + " mines.");
    document.getElementById("newGameSmiley").src = 'resources/images/face.svg';

    if (!analysisMode && analyse && autoPlayCheckBox.checked && acceptGuessesCheckBox.checked) {
        await startSolver();
    }

}

function doToggleFlag() {
    //console.log("DoToggleFlag");

    if (leftClickFlag) {
        document.getElementById("leftClickFlag").src = 'resources/images/flaggedWrong_thin.png';
        leftClickFlag = false;
    } else {
        document.getElementById("leftClickFlag").src = 'resources/images/flagged.png';
        leftClickFlag = true;
    }

}

async function updateHints(analyse) {

    // if we are in playing a game in learning mode then don't show the hints
    if (!analysisMode && learningMode) {
        analyse = false;
    }

    if (!board.isGameover() && !analysisMode && analyse && (showHintsCheckBox.checked || docOverlay.value != "none")) {
        await doAnalysis(false);
    } else {
        renderHints(false, false);
        justPressedAnalyse = false;
    }
}

async function changeTileSize(analyse) {

    TILE_SIZE = parseInt(docTileSize.value);

    //console.log("Changing tile size to " + TILE_SIZE);

    resizeCanvas(board.width, board.height);  // resize the canvas

    browserResized();  // do we need scroll bars?

    renderTiles(board.tiles); // draw the board

    await updateHints(analyse);

}

// expand or shrink the game display
function doToggleScreen() {

    //console.log("DoToggleScreen");

    if (isExpanded) {
        document.getElementById("controls").style.display = "block";
        document.getElementById("headerPanel").style.display = "block";
        document.getElementById("wholeboard").style.left = originalLeftBoard;
        document.getElementById("wholeboard").style.top = originalTopHeight;

        document.getElementById("messageBar").style.left = originalLeftMessage;
        isExpanded = false;
 
        document.getElementById("toggleScreen").innerHTML = "+";
        messageBarBottom.className = "";
        messageBar.className = "hidden";
        buttonBar.className = "";
        downloadBar.className = "";

         isExpanded = false;
    } else {
        originalLeftBoard = document.getElementById("wholeboard").style.left;
        originalLeftMessage = document.getElementById("messageBar").style.left;
        originalTopHeight = document.getElementById("wholeboard").style.top;
        document.getElementById("wholeboard").style.left = "0px";
        document.getElementById("wholeboard").style.top = "0px";
        document.getElementById("messageBar").style.left = "0px";

        document.getElementById("controls").style.display = "none";
        document.getElementById("headerPanel").style.display = "none";

        document.getElementById("toggleScreen").innerHTML = "-";

        messageBarBottom.className = "hidden";
        downloadBar.className = "hidden";
        buttonBar.className = "hidden";
        messageBar.className = "";

        isExpanded = true;
    }

    browserResized();

}



function showExportButtons(show) {
    if (show) {
        exportToLlama.className = "";
        exportToPtta.className = "";
    } else {
        exportToLlama.className = "hidden";
        exportToPtta.className = "hidden";
    }
    
}

// make the canvases large enough to fit the game
function resizeCanvas(width, height) {

    const boardWidth = width * TILE_SIZE;
    const boardHeight = height * TILE_SIZE;

    canvas.width = boardWidth;
    canvas.height = boardHeight;

    canvasHints.width = boardWidth;
    canvasHints.height = boardHeight;

}

function browserResized() {

    const boardElement = document.getElementById('board');

    const boardWidth = board.width * TILE_SIZE;
    const boardHeight = board.height * TILE_SIZE;

    const screenWidth = document.getElementById('canvas').offsetWidth - 10;

    let screenHeight;
    if (isExpanded) {
        screenHeight = document.getElementById('canvas').offsetHeight - 40;   // subtract some space to allow for the mine count panel and the hyperlink
    } else {
        screenHeight = document.getElementById('canvas').offsetHeight - 60;   // subtract some space to allow for the mine count panel and the hyperlink
    }
 
    //console.log("Available size is " + screenWidth + " x " + screenHeight);

    // things to determine
    let useWidth;
    let useHeight;
    let scrollbarYWidth;
    let scrollbarXHeight;

    // decide screen size and set scroll bars
    if (boardWidth > screenWidth && boardHeight > screenHeight) {  // both need scroll bars
        useWidth = screenWidth;
        useHeight = screenHeight;
        boardElement.style.overflowX = "scroll";
        boardElement.style.overflowY = "scroll";

        scrollbarYWidth = 0;    
        scrollbarXHeight = 0;

    } else if (boardWidth > screenWidth) {  // need a scroll bar on the bottom
        useWidth = screenWidth;
        boardElement.style.overflowX = "scroll";

        scrollbarXHeight = boardElement.offsetHeight - boardElement.clientHeight - 10;
        scrollbarYWidth = 0;

        if (boardHeight + scrollbarXHeight > screenHeight) {  // the scroll bar has made the height to large now !
            useHeight = screenHeight;
            boardElement.style.overflowY = "scroll";
            scrollbarXHeight = 0;
        } else {
            useHeight = boardHeight;
            boardElement.style.overflowY = "hidden";
        }

    } else if (boardHeight > screenHeight) {  // need a scroll bar on the right
        useHeight = screenHeight;
        boardElement.style.overflowY = "scroll";

        scrollbarYWidth = boardElement.offsetWidth - boardElement.clientWidth - 10;
        scrollbarXHeight = 0;

        if (boardWidth + scrollbarYWidth > screenWidth) {  // the scroll bar has made the width to large now !
            useWidth = screenWidth;
            scrollbarYWidth = 0;
            boardElement.style.overflowX = "scroll";
        } else {
            useWidth = boardWidth;
            boardElement.style.overflowX = "hidden";
        }

    } else {
        useWidth = boardWidth;
        boardElement.style.overflowX = "hidden";
        useHeight = boardHeight;
        boardElement.style.overflowY = "hidden";
        scrollbarYWidth = 0;
        scrollbarXHeight = 0;
    }

    //console.log("Usable size is " + useWidth + " x " + useHeight);
    //console.log("Scroll bar Y width  " + scrollbarYWidth);
    //console.log("Scroll bar X Height  " + scrollbarXHeight);

    // change the size of the viewable frame
    boardElement.style.width = (useWidth + scrollbarYWidth) + "px";
    boardElement.style.height = (useHeight + scrollbarXHeight) + "px";

    document.getElementById("display").style.width = (useWidth + scrollbarYWidth) + "px";

}

function onKeyDownEvent(e) {

    //console.log("Key pressed: " + e.key);
    let newValue = null;
    if (e.key == 'a') {
        if (!analysisButton.disabled) {  // don't allow the hotkey if the button is disabled
            doAnalysis(true);
        }

    } else if (analysisMode) {
        if (e.key == 'l') {   // 'L'
            lockMineCount.checked = !lockMineCount.checked;
        } else if (e.key == '0') {
            newValue = 0;
        } else if (e.key == '1') {  // '1'
            newValue = 1;
        } else if (e.key == '2') {
            newValue = 2;
        } else if (e.key == '3') {
            newValue = 3;
        } else if (e.key == '4') {
            newValue = 4;
        } else if (e.key == '5') {
            newValue = 5;
        } else if (e.key == '6') {
            newValue = 6;
        } else if (e.key == '7') {
            newValue = 7;
        } else if (e.key == '8') {
            newValue = 8;
        } else if (e.key == 'h') {
            const tile = hoverTile;
            tile.setCovered(true);
            window.requestAnimationFrame(() => renderTiles([tile]));
        } else if (e.key == 'f') {
            const tile = hoverTile;
            const tilesToUpdate = analysis_toggle_flag(tile, false);   // flag
            window.requestAnimationFrame(() => renderTiles(tilesToUpdate));
        } else if (e.key == 'm') {
            const tile = hoverTile;
            const tilesToUpdate = analysis_toggle_flag(tile, true);   // mine
            window.requestAnimationFrame(() => renderTiles(tilesToUpdate));
        }else if (e.key == 'v' && e.ctrlKey) {
            //console.log("Control-V pressed");
            navigator.clipboard.readText().then(
                clipText => newBoardFromString(clipText, false, true));
        } else if (e.key == 'ArrowRight') {
             if (replayMode) {
                if (e.shiftKey) {
                    replayForward("S");
                } else {
                    replayForward("1");
                }
            }
        } else if (e.key == 'ArrowLeft') {
            if (replayMode) {
                if (e.shiftKey) {
                    replayBackward("S");
                } else {
                    replayBackward("1");
                }
            }
        } else if (e.key == 'ArrowUp') {
            if (replayMode) {
                replayInterrupt = true;
            } else {
                changeMineCount(1);
            }
        } else if (e.key == 'ArrowDown') {
            if (!replayMode) {
                changeMineCount(-1);
            }
        }
    } else {  // play mode

        if (e.key == KeyBind.NEW_GAME && board.isGameover()) {
            apply();  // this is in the index.html file

        } else if (e.key == KeyBind.RIGHT_CLICK_KEY || e.key == KeyBind.LEFT_CLICK_KEY) {
            if (hoverTile != null) {
                const action = {};
                action.col = hoverTile.x;
                action.row = hoverTile.y;

                if (e.key == KeyBind.RIGHT_CLICK_KEY) {
                    action.which = 3;
                } else {
                    action.which = 1;
                }

                clickAction(action, false);
            }


        }
    }

    if (newValue == null) {
        return;
    }

    const tile = hoverTile;

    //console.log('tile is' + tile);
    // can't replace a flag
    if (tile == null || tile.isFlagged()) {
        return;
    }

    const flagCount = board.adjacentFoundMineCount(tile);
    const covered = board.adjacentCoveredCount(tile);

    // check it is a legal value
    if (newValue < flagCount || newValue > flagCount + covered) {
        return;
    }

    tile.setValue(newValue);

    // update the graphical board
    window.requestAnimationFrame(() => renderTiles([tile]));

}

function onKeyUpEvent(e) {
    if (!analysisMode) {
        if (e.key == KeyBind.LEFT_CLICK_KEY) {
            if (hoverTile != null) {
                const action = {};
                action.col = hoverTile.x;
                action.row = hoverTile.y;
                action.which = 1;
                releaseAction(action);
            }
        }
    }
}

async function replayForward(replayType) {

    if (replaying) {
        console.log("Replay is already in progress")
        return;
    }

    const size = replayData.replay.length;
    replayInterrupt = false;

    if (replayStep == size) {
        console.log("Replay can't advance beyond the end")
        return;
    }

    replaying = true;

    while (replayStep != size) {

        replayStep++;

        if (replayType == "S") {
            showMessage("Advancing to step " + replayStep + " of " + size);
            await sleep(1);
        }

        // clear the hints overlay
        window.requestAnimationFrame(() => renderHints(false));

        const step = replayData.replay[replayStep - 1];

        const tiles = [];

        // type 0 = clear, type 3 = chord
        if (step.type == 0 || step.type == 3) {
            let gameBlasted = false;
            for (let i = 0; i < step.touchCells.length; i = i + 5) {

                const x = step.touchCells[i];
                const y = step.touchCells[i + 1];
                const value = step.touchCells[i + 2];

                const tile = board.getTileXY(x, y);

                if (tile == null) {
                    console.log("Unable to find tile (" + x + "," + y + ")");
                    continue;
                } else {
                    //console.log("Tile (" + tile.getX() + "," + tile.getY() + ") to value " + value);
                }

                if (value < 9) {    // reveal value on tile
                    tile.setValue(value);
                    tiles.push(tile);

                } else if (value == 10) {  // add or remove flag

                    if (gameBlasted) {
                        tile.setBomb(true);
                    } else {
                        tile.toggleFlag();
                        if (tile.isFlagged()) {
                            board.bombs_left--;
                        } else {
                            board.bombs_left++;
                        }
                    }

                    tiles.push(tile);

                } else if (value == 11) {  // a tile which is a mine and is the cause of losing the game
                    gameBlasted = true;
                    tile.setBombExploded();
                    tiles.push(tile);

                } else if (value == 12) {  // a tile which is flagged but shouldn't be
                    board.bombs_left++;
                    tile.setBomb(false);
                    tiles.push(tile);

                } else {
                    console.log(tile.asText() + " Replay value '" + value + "' is not recognised");
                }

            }

        } else if (step.type == 1) {
            const x = step.x;
            const y = step.y;

            const tile = board.getTileXY(x, y);

            if (tile == null) {
                console.log("Unable to find tile (" + x + "," + y + ")");
                continue;
            }

            tile.toggleFlag();
            if (tile.isFlagged()) {
                board.bombs_left--;
            } else {
                board.bombs_left++;
            }
            tiles.push(tile);

        }
        // update the graphical board

        window.requestAnimationFrame(() => renderTiles(tiles));
        window.requestAnimationFrame(() => updateMineCount(board.bombs_left));

        // run the solver
        const options = {};

        if (docPlayStyle.value == "flag") {
            options.playStyle = PLAY_STYLE_FLAGS;
        } else if (docPlayStyle.value == "noflag") {
            options.playStyle = PLAY_STYLE_NOFLAGS;
        } else if (docPlayStyle.value == "eff") {
            options.playStyle = PLAY_STYLE_EFFICIENCY;
        } else {
            options.playStyle = PLAY_STYLE_NOFLAGS_EFFICIENCY;
        }

        options.fullProbability = true;
        options.advancedGuessing = false;
        options.verbose = false;
        options.hardcore = false;

        let hints;
        let other;

        const solve = await solver(board, options);  // look for solutions
        hints = solve.actions;
        other = solve.other;

        // determine the next tile to be clicked
        let doBreak = replayInterrupt;

        if (replayStep != size) {
            const nextStep = replayData.replay[replayStep];
            const nextTile = board.getTileXY(nextStep.x, nextStep.y);

            // see if the left click is definitely safe
            if (nextStep.type == 0 && nextTile.isCovered() && !nextTile.isFlagged() && nextTile.probability != 1) {
                replayData.breaks[replayStep] = true;
                doBreak = true;
            }

            // see if any of the click or chord affects a non-certain safe tile
            if (nextStep.type == 3) {
                for (let i = 0; i < nextStep.touchCells.length; i = i + 5) {

                    const x = nextStep.touchCells[i];
                    const y = nextStep.touchCells[i + 1];

                    const chordTile = board.getTileXY(x, y);

                    // only check the adjacent tiles, the others are the result of zeros being found
                    if (!nextTile.isAdjacent(chordTile)) {
                        continue;
                    }

                    if (chordTile.isCovered() && !chordTile.isFlagged() && chordTile.probability != 1) {
                        replayData.breaks[replayStep] = true;
                        doBreak = true;
                        break;
                    }
                }
            }
 
        }

        if (replayType == "1") {
            doBreak = true;
        }

        // only show the percentages if we are about to break
        window.requestAnimationFrame(() => renderHints(true, doBreak));

        if (replayStep != size) {
            const nextStep = replayData.replay[replayStep];
            showNextStep(nextStep);
        }

        if (doBreak) {
            break;
        }

    }

    const totalTime = replayData.replay[replayStep - 1].time;
    let clickTime = 0;

    if (replayStep != size) {
        //totalTime = replayData.replay[replayStep - 1].time;
        const prevStep = replayData.replay[replayStep];
        clickTime = prevStep.time - totalTime;

    }

    if (replayStep != 0) {
        prefixMessage("Total time: " + showDuration(totalTime) + ", Next move thinking time: " + showDuration(clickTime));
    }

    replaying = false;
 
}

async function replayBackward(replayType) {

    if (replaying) {
        console.log("Replay is already in progress")
        return;
    }

    const size = replayData.replay.length;
    replayInterrupt = false;

    if (replayStep == 0) {
        console.log("Replay can't move before the start")
        return;
    }

    replaying = true;

    while (replayStep != 0) {

        if (replayType == "S") {
            showMessage("Backwards to step " + replayStep + " of " + size);
            await sleep(1);
        }

        // clear the hints overlay
        window.requestAnimationFrame(() => renderHints(false));

        const step = replayData.replay[replayStep - 1];

        const tiles = [];

        if (step.type == 0 || step.type == 3) {

            let unGameBlasted = false;
            for (let i = 0; i < step.touchCells.length; i = i + 5) {

                const x = step.touchCells[i];
                const y = step.touchCells[i + 1];
                const value = step.touchCells[i + 2];

                const tile = board.getTileXY(x, y);

                if (tile == null) {
                    console.log("Unable to find tile (" + x + "," + y + ")");
                    continue;
                } else {
                    //console.log("Tile (" + tile.getX() + "," + tile.getY() + ") to value " + value);
                }

                if (value < 9) {    // reveal value on tile
                    tile.setCovered(true);
                    tiles.push(tile);

                } else if (value == 10) {  // add or remove flag

                    if (unGameBlasted) {
                        tile.setBomb(false);

                    } else {
                        tile.toggleFlag();
                        if (tile.isFlagged()) {
                            board.bombs_left--;
                        } else {
                            board.bombs_left++;
                        }
                    }

                    tiles.push(tile);

                } else if (value == 11) {  // a tile which is a mine and is the cause of losing the game
                    unGameBlasted = true;   // Any flagging after this is actually showing a mine
                    tile.setBomb(false);
                    tile.exploded = false;
                    tiles.push(tile);

                } else if (value == 12) {  // a tile which is flagged but shouldn't be - occurs at the end of the replay
                    board.bombs_left--;
                    tile.setBomb(null);
                    tiles.push(tile);

                } else {
                    console.log(tile.asText() + " Replay value '" + value + "' is not recognised");
                }

            }

        } else if (step.type == 1) {
            const x = step.x;
            const y = step.y;

            const tile = board.getTileXY(x, y);

            if (tile == null) {
                console.log("Unable to find tile (" + x + "," + y + ")");
                continue;
            }

            tile.toggleFlag();
            if (tile.isFlagged()) {
                board.bombs_left--;
            } else {
                board.bombs_left++;
            }
            tiles.push(tile);

        }
        // update the graphical board

        window.requestAnimationFrame(() => renderTiles(tiles));
        window.requestAnimationFrame(() => updateMineCount(board.bombs_left));

        replayStep--;

        if (replayData.breaks[replayStep] || replayType == "1" || replayInterrupt) {

            // run the solver
            const options = {};

            if (docPlayStyle.value == "flag") {
                options.playStyle = PLAY_STYLE_FLAGS;
            } else if (docPlayStyle.value == "noflag") {
                options.playStyle = PLAY_STYLE_NOFLAGS;
            } else if (docPlayStyle.value == "eff") {
                options.playStyle = PLAY_STYLE_EFFICIENCY;
            } else {
                options.playStyle = PLAY_STYLE_NOFLAGS_EFFICIENCY;
            }

            options.fullProbability = true;
            options.advancedGuessing = false;
            options.verbose = false;
            options.hardcore = false;

            let hints;
            let other;

            board.resetForAnalysis(false, true);
 
            const solve = await solver(board, options);  // look for solutions
            hints = solve.actions;
            other = solve.other;

            window.requestAnimationFrame(() => renderHints(true, true));

            // determine the next tile to be clicked
            const nextStep = replayData.replay[replayStep];
            showNextStep(nextStep);

            break;
        }

    }

    let totalTime = 0;
    let clickTime = 0;

    if (replayStep != 0) {
        totalTime = replayData.replay[replayStep - 1].time;

        const prevStep = replayData.replay[replayStep];
        clickTime = prevStep.time - totalTime;
    }

    if (replayStep != 0) {
        prefixMessage("Total time: " + showDuration(totalTime) + ", Next move thinking time: " + showDuration(clickTime));
    } else {
        showMessage("");
    }

    replaying = false;

}

function showNextStep(step) {

    const x = step.x;
    const y = step.y;
    const type = step.type;

    const nextTile = board.getTileXY(x, y);
    window.requestAnimationFrame(() => renderBorder([nextTile], (type == 1)));

}

function showDuration(milliseconds) {

    let work = milliseconds;
    const mins = Math.floor(work / 60000);

    work = work - mins * 60000;
    const secs = work / 1000;

    if (mins > 0) {
        if (secs < 10) {
            return mins + ":0" + secs.toFixed(3);
        } else {
            return mins + ":" + secs.toFixed(3);
        }
       
    } else {
        return secs.toFixed(3);
    }

}

async function sleep(msec) {
    return new Promise(resolve => setTimeout(resolve, msec));
}

async function doAnalysis(fullBFDA) {

    if (canvasLocked) {
        console.log("Already analysing... request rejected");
        return;
    } else {
        console.log("Doing analysis");
        analysisButton.disabled = true;
        canvasLocked = true;
    }

    // put out a message and wait long enough for the ui to update
    showMessage("Analysing...");
    await sleep(1);

    // this will set all the obvious mines which makes the solution counter a lot more efficient on very large boards
    if (analysisMode) {
        const flagIsMine = document.getElementById("flagIsMine").checked;
        board.resetForAnalysis(!replayMode && flagIsMine, true);  // in replay mode don't treat flags as mines
    }
 
    const solutionCounter = solver.countSolutions(board);

    if (solutionCounter.finalSolutionsCount != 0) {

         const options = {};
        if (docPlayStyle.value == "flag") {
            options.playStyle = PLAY_STYLE_FLAGS;
        } else if (docPlayStyle.value == "noflag") {
            options.playStyle = PLAY_STYLE_NOFLAGS;
        } else if (docPlayStyle.value == "eff") {
            options.playStyle = PLAY_STYLE_EFFICIENCY;
        } else {
            options.playStyle = PLAY_STYLE_NOFLAGS_EFFICIENCY; 
        } 

        options.fullProbability = true;
        //options.guessPruning = guessAnalysisPruning;
        options.fullBFDA = fullBFDA;
        options.hardcore = docHardcore.checked;

        if (docOverlay.value == "zero") {
            options.calculateZeros = true;
        }

        const solve = await solver(board, options);  // look for solutions
        const hints = solve.actions;

        justPressedAnalyse = fullBFDA;

        if (fullBFDA || showHintsCheckBox.checked) {
            window.requestAnimationFrame(() => renderHints(true));
        } else {
            window.requestAnimationFrame(() => renderHints(false));
            showMessage("Press the 'Analyse' button to see the solver's suggested move.");
        }

        // show the next tile to be clicked if in replay mode
        if (analysisMode && replayMode) {
            const nextStep = replayData.replay[replayStep];
            showNextStep(nextStep);
        }
 
    } else {
        showMessage("The board is in an invalid state");
        window.requestAnimationFrame(() => renderHints(false, false));
    }

    // by delaying re-enabling we absorb any secondary clicking of the button / hot key
    setTimeout(function () { analysisButton.disabled = false; }, 200);
    canvasLocked = false;

}

async function checkBoard() {

    if (canvasLocked) {
        console.log("Not checking the board because analysis is being done");
    }

    // this will set all the obvious mines which makes the solution counter a lot more efficient on very large boards
    //board.resetForAnalysis(true, true);
 
    const currentBoardHash = board.getHashValue();

    if (currentBoardHash == previousBoardHash) {
        return;
    } 

    previousBoardHash = currentBoardHash;

    // build the analysis URL Query string
    placeAnalysisQuery();

    // only check the board in analysis mode
    if (!analysisMode || replayMode) {
        return;
    }

    // lock the canvas while we check the board
    canvasLocked = true;

    window.requestAnimationFrame(() => renderHints(false, false));

    console.log("Checking board with hash " + currentBoardHash);

    // this will set all the obvious mines which makes the solution counter a lot more efficient on very large boards
    const badTile = board.resetForAnalysis(true, true);
    if (badTile != null) {
        analysisButton.disabled = true;
        showMessage("The board is in an invalid state. Tile " + badTile.asText() + " is invalid.");
        canvasLocked = false;
        return;
    }

    const solutionCounter = solver.countSolutions(board);
    board.resetForAnalysis(true, false);

    if (solutionCounter.finalSolutionsCount != 0) {
        analysisButton.disabled = false;
        copyToPlayerButton.disabled = false;
        //showMessage("The board has" + solutionCounter.finalSolutionsCount + " possible solutions");
        let logicText;
        if (solutionCounter.clearCount != 0) {
            logicText = "There are safe tile(s). ";
        } else {
            logicText = "There are no safe tiles. ";
        }

        /*
        if (board.bestTree != null) {
            const bestTile = board.bestTree.getBestMove();
            if (bestTile != null) {
                console.log("Best tile is " + bestTile.asText());
            }
        }
        */

        showMessage("The board is valid. " + board.getFlagsPlaced() + " Mines placed. " + logicText + formatSolutions(solutionCounter.finalSolutionsCount));
        
    } else {
        let msg = "";
        if (solutionCounter.invalidReasons.length > 0) {
            msg = solutionCounter.invalidReasons[0];
        }
        analysisButton.disabled = true;
        copyToPlayerButton.disabled = true;
        //showMessage("The board is in an invalid state. " + msg + " " + board.getFlagsPlaced() + " Mines placed. ");
        showMessage("The board is in an invalid state. " + msg);
    }

    canvasLocked = false;
}

function placeAnalysisQuery() {

    let compressed = null;
    if (urlQueryString.checked) {
        compressed = board.getSimpleCompressedData();
    } else {
        compressed = null;
    }

    if (previousAnalysisQuery != compressed) {
        setURLParms("analysis", compressed);
        previousAnalysisQuery = compressed;
    }

}

// draw a tile to the canvas
function draw(x, y, tileType) {

    //console.log('Drawing image...');

    if (tileType == BOMB || tileType == SKULL) {
        ctx.drawImage(images[0], x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);  // before we draw the bomb depress the square
    }

    ctx.drawImage(images[tileType], x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);

}

function resetTileDisplay(tile, tileType) {
    if (board.isGameover() || canvasLocked || tile == null) {
        return;
    }

    if (!tile.isCovered()) {
        for (let adjTile of board.getAdjacent(tile)) {
            if (adjTile.isCovered() && !adjTile.isFlagged()) {
                draw(adjTile.x, adjTile.y, tileType);
            }
        }
    } else if (!tile.isFlagged()) {
        draw(tile.x, tile.y, tileType);
    }
}

// have the tooltip follow the mouse
function followCursor(e) {

    //console.log("Follow cursor, touch event? " + e.sourceCapabilities.firesTouchEvents);

    // if we got here from a touch event then don't do tool tip
    if (supportsInputDeviceCapabilities && e.sourceCapabilities != null && e.sourceCapabilities.firesTouchEvents) {
        tooltip.innerText = "";
        return;
    }

    // get the tile we're over
    const row = Math.floor(e.offsetY / TILE_SIZE);
    const col = Math.floor(e.offsetX / TILE_SIZE);
    const currentTile = board.getTileXY(col, row);
    
    if (hoverTile == null || !hoverTile.isEqual(currentTile)) {
        hoverTile = currentTile;
    } else {
        alignToolTip(e);
        return;
    }
   

    //console.log("Following cursor at X=" + e.offsetX + ", Y=" + e.offsetY);

    if (dragging && analysisMode) {

        const tile = hoverTile;
        let render;

        if (!tile.isEqual(dragTile)) {

            dragTile = tile;  // remember the latest tile

            // not covered or flagged
            if (dragButton == 1) {  // Left button
                if (tile.isCovered() && !tile.isFlagged()) {
                    const flagCount = board.adjacentFoundMineCount(tile);
                    tile.setValue(flagCount);
                } else {
                    tile.setCovered(true);
                }

                render = [tile];

            } else if (dragButton == 3) {  // right button
                render = analysis_toggle_flag(tile, e.shiftKey);
            }

            // update the graphical board
            window.requestAnimationFrame(() => renderTiles(render));
        }

    } else if (dragging && !analysisMode) {

        const tile = hoverTile;

        if (!tile.isEqual(dragTile)) {
            resetTileDisplay(dragTile, HIDDEN);

            dragTile = tile;  // remember the latest tile

            resetTileDisplay(dragTile, 0);
        }
    }

    // || hasTouchScreen)
    if (row >= board.height || row < 0 || col >= board.width || col < 0 ) {
        //console.log("outside of game boundaries!!");
        tooltip.innerText = "";
        tooltip.style.display = "none";
        return;
    } else {
        const tile = board.getTileXY(col, row);
        // if not showing hints don't show hint
        if (showHintsCheckBox.checked && !learningMode || analysisMode || justPressedAnalyse) {
            tooltip.innerText = tile.asText() + " " + tile.getHintText();
        } else {
            tooltip.innerText = tile.asText();
        }
        tooltip.style.display = "inline-block";
    }

    // if we are showing x-rays then populate the x-ray table
    if (doProbabilityXRay) {
        populateXRayTable(hoverTile);
    }
 
    alignToolTip(e);

    /*
    const screenWidth = window.innerWidth;
    const tooltipWidth = tooltip.offsetWidth;

    if (tooltipOnLeft) {
        tooltipOnLeft = e.clientX - 2 * TILE_SIZE - tooltipWidth >= 0;
    } else {
        tooltipOnLeft = e.clientX + 2 * TILE_SIZE + tooltipWidth >= screenWidth;
    }

    if (isExpanded) {
        if (tooltipOnLeft) {
            tooltip.style.left = (e.clientX - 2 * TILE_SIZE - 12 - tooltipWidth) + 'px';
        } else {
            tooltip.style.left = (e.clientX + 2 * TILE_SIZE - 12) + 'px';
        }
        tooltip.style.top = (e.clientY - tooltip.offsetHeight / 2 - 5) + 'px';
    } else {
        if (tooltipOnLeft) {
            tooltip.style.left = (e.clientX - 2 * TILE_SIZE - 182 - tooltipWidth) + 'px';
        } else {
            tooltip.style.left = (e.clientX + 2 * TILE_SIZE - 182) + 'px';
        }
        tooltip.style.top = (e.clientY - tooltip.offsetHeight / 2 - 70) + 'px';
    }
    */
}

function alignToolTip(e) {

    const screenWidth = window.innerWidth;
    const tooltipWidth = tooltip.offsetWidth;

    if (tooltipOnLeft) {
        tooltipOnLeft = e.clientX - 2 * TILE_SIZE - tooltipWidth >= 0;
    } else {
        tooltipOnLeft = e.clientX + 2 * TILE_SIZE + tooltipWidth >= screenWidth;
    }

    if (isExpanded) {
        if (tooltipOnLeft) {
            tooltip.style.left = (e.clientX - 2 * TILE_SIZE - 12 - tooltipWidth) + 'px';
        } else {
            tooltip.style.left = (e.clientX + 2 * TILE_SIZE - 12) + 'px';
        }
        tooltip.style.top = (e.clientY - tooltip.offsetHeight / 2 - 5) + 'px';
    } else {
        if (tooltipOnLeft) {
            tooltip.style.left = (e.clientX - 2 * TILE_SIZE - 182 - tooltipWidth) + 'px';
        } else {
            tooltip.style.left = (e.clientX + 2 * TILE_SIZE - 182) + 'px';
        }
        tooltip.style.top = (e.clientY - tooltip.offsetHeight / 2 - 70) + 'px';
    }

}

function mouseUpEvent(e) {
    // get the tile we're over
    const action = {};
    action.row = Math.floor(e.offsetY / TILE_SIZE);
    action.col = Math.floor(e.offsetX / TILE_SIZE);
    // e.which is the button being held
    action.which = e.which;
    releaseAction(action);
}

function releaseAction(action) {
    if (dragging) {
        //console.log("Dragging stopped due to  mouse up event");
        dragging = false;

        if (!analysisMode) {
            if (board.isGameover()) {
                console.log("The game is over - no action to take");
                return;
            }
        
            if (canvasLocked) {
                console.log("The canvas is logically locked - this happens while the previous click is being processed");
                return;
            }

            let message;

            const tile = board.getTileXY(action.col, action.row);

            resetTileDisplay(tile, HIDDEN);

            if (tile.isFlagged()) {  // no point clicking on an tile with a flag on it
                console.log("Tile has a flag on it - no action to take");
                return;
            }

            if (!board.isStarted()) {
                //message = {"id" : "new", "index" : board.xy_to_index(col, row), "action" : 1};
                board.setStarted();
            }

            //if (!tile.isCovered()) {  // no point clicking on an already uncovered tile
            //	console.log("Tile is already revealed - no action to take");
            //	return;
            //}

            if (!tile.isCovered()) {  // clicking on a revealed tile is considered chording
                if (board.canChord(tile)) {

                    // check that the tiles revealed by the chord are safe
                    if (docHardcore.checked) {

                        let uncertainChords = [];
                        let lethalChord = false;
                        for (let adjTile of board.getAdjacent(tile)) {
                            if (adjTile.isCovered() && !adjTile.isFlagged() && adjTile.getHasHint()) {
                                if (adjTile.probability == 0) {  // chording onto a certain mine
                                    lethalChord = true;
                                    break;
                                } else if (adjTile.probability != 1) {  // guessing by chording, outcome uncertain
                                    uncertainChords.push(adjTile);
                                }
                            }
                        }

                        // if it's a lethal chord then let the game end normally
                        if (!lethalChord && uncertainChords.length > 0 && board.hasSafeTile()) {
                            board.setGameLost();

                            for (let uncertainTile of uncertainChords) {
                                uncertainTile.setSkull(true);
                            }

                            renderTiles(uncertainChords);

                            showMessage("Hard Core: Game is lost because you guessed (by chording) when there were safe tiles!");
                            console.log("Chord is not hardcore valid");

                            return;
                        }

                    }


                    message = { "header": board.getMessageHeader(), "actions": [{ "index": board.xy_to_index(action.col, action.row), "action": 3 }] }; //chord
                } else {
                    console.log("Tile is not able to be chorded - no action to take");
                    return;
                }

            } else {

                // if playing hardcore and we click a non-certain tile when there is a certain safe tile
                // if the tile is a mine let it fail normally
                if (docHardcore.checked && tile.getHasHint() && tile.probability != 1 && tile.probability != 0 && board.hasSafeTile()) {
                    board.setGameLost();

                    tile.setSkull(true);
                    renderTiles([tile]);

                    showMessage("Hard Core: Game is lost because you guessed when there were safe tiles!");
                    console.log("Move is not hardcore valid");

                    return;
                }

                message = { "header": board.getMessageHeader(), "actions": [{ "index": board.xy_to_index(action.col, action.row), "action": 1 }] }; // click
            }

            // one last check before we send the message
            if (canvasLocked) {
                console.log("The canvas is logically locked");
                return;
            } else {
                canvasLocked = true;
            }

            // remove the analysis parm when playing a game
            //setURLParms("analysis", null);

            justPressedAnalyse = false;

            sendActionsMessage(message);
        }
    }
}

function on_mouseEnter(e) {

    tooltip.style.display = "inline-block";

    // get the tile we're over
    const row = Math.floor(e.offsetY / TILE_SIZE);
    const col = Math.floor(e.offsetX / TILE_SIZE);
    //hoverTile = board.getTileXY(col, row);

    if (!analysisMode && e.which == 1) {
        // allow for dragging and remember the tile we just changed
        dragging = true;
        dragTile = board.getTileXY(col, row);
        resetTileDisplay(dragTile, 0);
    }
 
}

function on_mouseLeave(e) {

    hoverTile = null;

    tooltip.style.display = "none";

    if (dragging) {
        //console.log("Dragging stopped due to mouse off canvas");
        dragging = false;

        if (!analysisMode) {
            resetTileDisplay(dragTile, HIDDEN);
        }
    }

}

// mouse button clicked on the board
function mouseDownEvent(event) {

    //console.log("Click event at X=" + event.offsetX + ", Y=" + event.offsetY);

    const action = {};
    action.row = Math.floor(event.offsetY / TILE_SIZE);
    action.col = Math.floor(event.offsetX / TILE_SIZE);
    action.which = event.which;

    clickAction(action, event.shiftKey);

}

// stuff to do when we click on the board
function clickAction(action, shifted) {

    if (board.isGameover()) {
        console.log("The game is over - no action to take");
        return;
    }

    if (canvasLocked) {
        console.log("The canvas is logically locked - this happens while the previous click is being processed");
        return;
    } 

    if (analysisMode && replayMode) {
        console.log("Input is locked when in Replay mode");
        return;
    }

    //const row = Math.floor(event.offsetY / TILE_SIZE);
    //const col = Math.floor(event.offsetX / TILE_SIZE);

    //console.log("Resolved to Col=" + col + ", row=" + row);

    let message;

    if (action.row >= board.height || action.row < 0 || action.col >= board.width || action.col < 0) {
        console.log("Click outside of game boundaries!!");
        return;

    } else if (analysisMode) {  // analysis mode

        const button = action.which;

        const tile = board.getTileXY(action.col, action.row);

        let tiles = [];

        if (button == 1) {   // left mouse button

            if (tile.isFlagged()) {  // no point clicking on an tile with a flag on it
                console.log("Tile has a flag on it - no action to take");
                return;
            }

            if (!board.isStarted()) {
                 board.setStarted();
            }

            // allow for dragging and remember the tile we just changed
            dragging = true;
            dragTile = tile;
            dragButton = 1;

            if (tile.isCovered()) {
                const flagCount = board.adjacentFoundMineCount(tile);
                tile.setValue(flagCount);
            } else {
                tile.setCovered(true);
            }

            tiles.push(tile);

        } else if (button == 3) {  // right mouse button

            // toggle the flag and return the tiles which need to be redisplayed
            tiles = analysis_toggle_flag(tile, shifted);

            dragging = true;
            dragTile = tile;
            dragButton = 3;

            console.log("Number of mines " + board.num_bombs + ",  mines left to find " + board.bombs_left);

        } else {
            console.log("Mouse button " + button + " ignored");
            return;
        }

        // update the graphical board
        window.requestAnimationFrame(() => renderTiles(tiles));

    } else {  // play mode
        const button = action.which

        const tile = board.getTileXY(action.col, action.row);

        if (button == 1 && !leftClickFlag) {   // left mouse button and not left click flag

            //if (tile.isFlagged()) {  // no point clicking on an tile with a flag on it
            //    console.log("Tile has a flag on it - no action to take");
            //    return;
            //}

            // allow for dragging and remember the tile we just changed
            dragging = true;
            dragTile = tile;

            resetTileDisplay(tile, 0);

            return;

        } else if (button == 3 || leftClickFlag) {  // right mouse button or left click flag

            if (!tile.isCovered()) {  // no point flagging an already uncovered tile
                return;
            }

            if (!board.isStarted()) {
                console.log("Can't flag until the game has started!");
                return;
            } else {
                message = { "header": board.getMessageHeader(), "actions": [{ "index": board.xy_to_index(action.col, action.row), "action": 2 }] };
            }

        } else {
            console.log("Mouse button " + button + " ignored");
            return;
        }
    }

    // we don't need to send a message if we are drawing a board in analysis mode
    if (!analysisMode) {
        // one last check before we send the message
        if (canvasLocked) {
            console.log("The canvas is logically locked");
            return;
        } else {
            canvasLocked = true;
        }

        // remove the analysis parm when playing a game
        //setURLParms("analysis", null);

        justPressedAnalyse = false;

        sendActionsMessage(message);
    }

}

/**
 * toggle the flag and update any adjacent tiles
 * Return the tiles which need to be redisplayed
 */
function analysis_toggle_flag(tile, shifted) {

    const tiles = [];

    //if (!tile.isCovered()) {
    //    tile.setCovered(true);
    //}

    let delta;
    if (tile.analysisBomb) {
        if (!shifted) {
            return tiles;
        }
        delta = -1;
        tile.foundBomb = false;
        tile.analysisBomb = false;

    } else if (tile.isFlagged()) {
        if (shifted) { // can't place a mine on a flag'
            return tiles; 
        }
        delta = -1;
        tile.foundBomb = false;

    } else {
        if (lockMineCount.checked && board.bombs_left == 0) {
            showMessage("Can't reduce mines to find to below zero when the mine count is locked");
            return tiles;
        }
        delta = 1;
        tile.foundBomb = shifted || document.getElementById("flagIsMine").checked;  // in analysis mode we believe the flags are mines
        if (shifted) {
           tile.analysisBomb = true;  // this means the display shows a mine not a flag
        }
    }

    // if we have locked the mine count then adjust the bombs left 
    if (lockMineCount.checked) {
        //if (delta == 1 && board.bombs_left == 0) {
        //    showMessage("Can't reduce mines to find to below zero when the mine count is locked");
        //    return tiles;
        //}
        board.bombs_left = board.bombs_left - delta;
        window.requestAnimationFrame(() => updateMineCount(board.bombs_left));

    } else {   // otherwise adjust the total number of bombs
        const tally = board.getFlagsPlaced();
        board.num_bombs = tally + board.bombs_left + delta;
    }


    if (!tile.isCovered()) {
        tile.setCovered(true);
    }

    // if the adjacent tiles values are in step then keep them in step
    if (buildMode.checked) {
        const adjTiles = board.getAdjacent(tile);
        for (let i = 0; i < adjTiles.length; i++) {
            const adjTile = adjTiles[i];

            const maxValue = board.getAdjacent(adjTile).length;

            //const adjFlagCount = board.adjacentFlagsPlaced(adjTile);
            //if (adjTile.getValue() == adjFlagCount) {
            //adjTile.setValueOnly(adjFlagCount + delta);

            // check the tiles value is between zero and # of adjacent tiles
            if (adjTile.getValue() + delta >= 0 && adjTile.getValue() + delta <= maxValue && !adjTile.isFlagged()) {
                adjTile.setValueOnly(adjTile.getValue() + delta);
                tiles.push(adjTile);
            }

            //}
        }
    }

    //if (!shifted) {
       tile.toggleFlag();
    //}

    tiles.push(tile);

    return tiles;
}


function on_mouseWheel(event) {

    // can't change tiles value when playing a game
    if (!analysisMode) {
        return;
    }

    // Can't change tiles value during replay mode
    if (analysisMode && replayMode) {
        return;
    }

    //console.log("Mousewheel event at X=" + event.offsetX + ", Y=" + event.offsetY);

    const row = Math.floor(event.offsetY / TILE_SIZE);
    const col = Math.floor(event.offsetX / TILE_SIZE);

    //console.log("Resolved to Col=" + col + ", row=" + row);

    const delta = Math.sign(event.deltaY);

    const tile = board.getTileXY(col, row);

    // can't update a value on a flagged tile
    if (tile.isFlagged()) {
        return;
    }

    const flagCount = board.adjacentFoundMineCount(tile);
    const covered = board.adjacentCoveredCount(tile);

    //console.log("flag=" + flagCount + ", Covered=" + covered);

    let newValue;
    if (tile.isCovered()) {
        newValue = flagCount;
    } else {
        newValue = tile.getValue() + delta;
    }
 
    if (newValue < flagCount) {
        newValue = flagCount + covered;
    } else if (newValue > flagCount + covered) {
        newValue = flagCount;
    }

    tile.setValue(newValue);

     // update the graphical board
    window.requestAnimationFrame(() => renderTiles([tile]));

}

function on_mouseWheel_minesLeft(event) {

    // Can't change the number of mines left when playing a game
    if (!analysisMode) {
        return;
    }

    // Can't change the number of mines left during replay mode
    if (analysisMode && replayMode) {
        return;
    }

    //console.log("Mousewheel event at X=" + event.offsetX + ", Y=" + event.offsetY);

    let delta = Math.sign(event.deltaY);

    const digit = Math.floor(event.offsetX / DIGIT_WIDTH);

    //console.log("Mousewheel event at X=" + event.offsetX + ", Y=" + event.offsetY + ", digit=" + digit);

    //let newCount = board.bombs_left;

    const digits = getDigitCount(board.bombs_left);

    if (digit == digits - 1) {
         
    } else if (digit == digits - 2) {
        delta = delta * 10;
    } else {
        delta = delta * 10;
    }

    changeMineCount(delta);
    
    /*
    const flagsPlaced = board.getFlagsPlaced();

    if (newCount < 0) {
        board.bombs_left = 0;
        board.num_bombs = flagsPlaced;
    } else if (newCount > 9999) {
        board.bombs_left = 9999;
        board.num_bombs = 9999 + flagsPlaced;
    } else {
        board.bombs_left = newCount;
        board.num_bombs = newCount + flagsPlaced;
    }

    window.requestAnimationFrame(() => updateMineCount(board.bombs_left));
    */

}

function changeMineCount(delta) {

    let newCount = board.bombs_left + delta;

    const flagsPlaced = board.getFlagsPlaced();

    if (newCount < 0) {
        board.bombs_left = 0;
        board.num_bombs = flagsPlaced;
    } else if (newCount > 9999) {
        board.bombs_left = 9999;
        board.num_bombs = 9999 + flagsPlaced;
    } else {
        board.bombs_left = newCount;
        board.num_bombs = newCount + flagsPlaced;
    }

    window.requestAnimationFrame(() => updateMineCount(board.bombs_left));
}

// reads a file dropped onto the top of the minesweeper board
async function dropHandler(ev) {
    console.log('File(s) dropped');

    // Prevent default behavior (Prevent file from being opened)
    ev.preventDefault();

    if (ev.dataTransfer.items) {
        console.log("Using Items Data Transfer interface");
        // Use DataTransferItemList interface to access the file(s)
        for (let i = 0; i < ev.dataTransfer.items.length; i++) {
            // If dropped items aren't files, reject them
            if (ev.dataTransfer.items[i].kind === 'file') {
                const file = ev.dataTransfer.items[i].getAsFile();
                console.log('... file[' + i + '].name = ' + file.name);

                if (file.name.endsWith(".mbf") || file.name.endsWith(".abf")) {
                    if (!analysisMode) {
                        newGameFromBlob(file);
                        break; // only process the first one
                    } else {
                        newBoardFromBlob(file)
                        break;
                    }
                } else if (file.name.endsWith(".msor")) {
                    loadReplayData(file);
                    break;
                } else { 
                    newBoardFromFile(file);
                    break; // only process the first one
                }
  
            }
        }
    } else {
        // Use DataTransfer interface to access the file(s)
        console.log("File Transfer Interface not supported");
        for (let i = 0; i < ev.dataTransfer.files.length; i++) {
            console.log('... file[' + i + '].name = ' + ev.dataTransfer.files[i].name);
        }
    }
}

// Prevent default behavior (Prevent file from being opened)
function dragOverHandler(ev) {
    //console.log('File(s) in drop zone');
    ev.preventDefault();
}

function buildMessageFromActions(actions, safeOnly) {

    const message = { "header": board.getMessageHeader(), "actions": [] };

    for (let i = 0; i < actions.length; i++) {

        const action = actions[i];

        if (action.action == ACTION_CHORD) {
            message.actions.push({ "index": board.xy_to_index(action.x, action.y), "action": 3 });

        } else if (action.prob == 0) {   // zero safe probability == mine
            message.actions.push({ "index": board.xy_to_index(action.x, action.y), "action": 2 });

        } else {   // otherwise we're trying to clear
            if (!safeOnly || safeOnly && action.prob == 1) {
                message.actions.push({ "index": board.xy_to_index(action.x, action.y), "action": 1 });
            }
        }
    }

    return message;

}


// send a JSON message to the server describing what action the user made
async function sendActionsMessage(message) {

    const solverStart = Date.now();

    const outbound = JSON.stringify(message);

    console.log("==> " + outbound);

    // either play locally or send to server
    let reply;
    if (PLAY_CLIENT_SIDE) {
        reply = await handleActions(message);
    } else {
        const json_data = await fetch("/data", {
            method: "POST",
            body: outbound,
            headers: new Headers({
                "Content-Type": "application/json"
            })
        });

        reply = await json_data.json();
    }

    console.log("<== " + JSON.stringify(reply));
    //console.log(reply.header);

    if (board.id != reply.header.id) {
        console.log("Game when message sent " + reply.header.id + " game now " + board.id + " ignoring reply");
        // Canvas was already unlocked when the new game started, but could be locked because of analysis
        // canvasLocked = false;
        return;
    }

    if (board.seed == 0) {
        board.seed = reply.header.seed;
        console.log("Setting game seed to " + reply.header.seed);
        seedText.value = board.seed;
        if (board.num_bombs != reply.header.mines) {
            console.log("Number of mines changed from  " + board.num_bombs + " to " + reply.header.mines);
            board.num_bombs = reply.header.mines;
            board.bombs_left = board.num_bombs;
        }
    }

    if (reply.header.status == "lost") { 
        document.getElementById("canvas").style.cursor = "default";
        board.setGameLost();
    } else if (reply.header.status == "won") {
        document.getElementById("canvas").style.cursor = "default";
        board.setGameWon();
    } 

    if (reply.tiles.length == 0) {
        showMessage("Unable to continue");
        document.getElementById("canvas").style.cursor = "default";
        canvasLocked = false;
        return;
    }

    // add the hyperlink the hyperlink
    if (reply.header.url != null) {
        //showDownloadLink(true, reply.header.url);
    }
 
    // translate the message and redraw the board
    const tiles = [];
    const prevMineCounter = board.bombs_left;

    // apply the changes to the logical board
    for (let i = 0; i < reply.tiles.length; i++) {

        const target = reply.tiles[i];

        const index = target.index;
        const action = target.action;

        const tile = board.getTile(index);

        if (action == 1) {    // reveal value on tile
            tile.setValue(target.value);
            tiles.push(tile);

        } else if (action == 2) {  // add or remove flag
            if (target.flag != tile.isFlagged()) {
                tile.toggleFlag();
                if (tile.isFlagged()) {
                    board.bombs_left--;
                } else {
                    board.bombs_left++;
                }
                tiles.push(tile);
                if (reductionCheckBox.checked) {
                    tiles.push(...board.getAdjacent(tile));
                } 
            }

        } else if (action == 3) {  // a tile which is a mine (these get returned when the game is lost)
            board.setGameLost();
            tile.setBomb(true);
            tiles.push(tile);

        } else if (action == 4) {  // a tile which is a mine and is the cause of losing the game
            board.setGameLost();
            tile.setBombExploded();
            tiles.push(tile);

        } else if (action == 5) {  // a tile which is flagged but shouldn't be
            tile.setBomb(false);
            tiles.push(tile);

        } else {
            console.log("action " + action + " is not valid");
        }

    }

    // update the mine count if a flag has changed
    if (prevMineCounter != board.bombs_left) {
        window.requestAnimationFrame(() => updateMineCount(board.bombs_left));
    }

    // update the graphical board
    window.requestAnimationFrame(() => renderTiles(tiles));

    if (board.isGameover()) {
        console.log("Game is over according to the server");
        console.log("https://llamasweeper.com/#/game/zini-explorer?b=" + reply.header.boardDescriptor + "&m=" + reply.header.mineString);
        console.log("https://pttacgfans.github.io/Minesweeper-ZiNi-Calculator/?b=" + reply.header.boardDescriptor + "&m=" + reply.header.mineString);
        console.log("https://davidnhill.github.io/JSMinesweeper/index.html?b=" + reply.header.boardDescriptor + "&m=" + reply.header.mineString);

        exportParms = "?b=" + reply.header.boardDescriptor + "&m=" + reply.header.mineString;

        showExportButtons(true);

        canvasLocked = false;
        window.requestAnimationFrame(() => renderHints(false));  // clear the hints overlay

        const value3BV = reply.header.value3BV;
        const solved3BV = reply.header.solved3BV;
        const actionsMade = reply.header.actions;

        let efficiency;
        if (reply.header.status == "won") {
            efficiency = (100 * value3BV / actionsMade).toFixed(2) + "%";
            document.getElementById("newGameSmiley").src = 'resources/images/face_win.svg';
        } else {
            efficiency = (100 * solved3BV / actionsMade).toFixed(2) + "%";
            document.getElementById("newGameSmiley").src = 'resources/images/face_lose.svg';
        }

        showMessage("The game has been " + reply.header.status + ". 3BV: " + solved3BV + "/" + value3BV + ",  Actions: " + actionsMade + ",  Efficiency: " + efficiency);
        return;
    }

    //const solverStart = Date.now();
    await handleSolver(solverStart, reply.header.id);

    return reply;

}

async function handleSolver(solverStart, headerId) {
    let assistedPlay = docFastPlay.checked;
    let assistedPlayHints;
    if (assistedPlay) {
        assistedPlayHints = board.findAutoMove();
        if (assistedPlayHints.length == 0) {
            assistedPlay = false;
        }
    } else {
        assistedPlayHints = [];
    }

    // do we want to show hints
    if (showHintsCheckBox.checked || autoPlayCheckBox.checked || assistedPlayHints.length != 0 || docOverlay.value != "none" || docHardcore.checked) {

        document.getElementById("canvas").style.cursor = "wait";

        const options = {};
        if (docPlayStyle.value == "flag") {
            options.playStyle = PLAY_STYLE_FLAGS;
        } else if (docPlayStyle.value == "noflag") {
            options.playStyle = PLAY_STYLE_NOFLAGS;
        } else if (docPlayStyle.value == "eff") {
            options.playStyle = PLAY_STYLE_EFFICIENCY;
        } else {
            options.playStyle = PLAY_STYLE_NOFLAGS_EFFICIENCY;
        } 

        options.fullProbability = true;
        options.hardcore = docHardcore.checked;

        if (docOverlay.value == "zero") {
            options.calculateZeros = true;
        }

        // learn mode only requires we go as far as getting safe tiles
        if (!analysisMode && learningMode) {
            options.advancedGuessing = false;
        }

        let hints;
        let other;
        if (assistedPlay) {
            hints = assistedPlayHints;
            other = [];
        } else {
            const solve = await solver(board, options);  // look for solutions
            hints = solve.actions;
            other = solve.other;
        }

        const solverDuration = Date.now() - solverStart;

        if (board.id != headerId) {
            console.log("Game when Solver started " + headerId + " game now " + board.id + " ignoring solver results");
            // Canvas was already unlocked when the new game started, but could be locked because of analysis
            // canvasLocked = false;
            return;
        }

        // only show the hints if the hint box is checked
        if (learningMode) {
            window.requestAnimationFrame(() => renderHints(false,false));  // clear the hints and the overlay
            showMessage("In learning mode press the 'Analyse' button to see the solver's suggested move.");
        } else if (showHintsCheckBox.checked) {
            window.requestAnimationFrame(() => renderHints(true));
        } else {
            window.requestAnimationFrame(() => renderHints(false));  // clear the hints overlay
            showMessage("Press the 'Analyse' button to see the solver's suggested move.");
        }

        if (autoPlayCheckBox.checked || assistedPlay) {
            if (hints.length > 0 && (hints[0].prob == 1 || hints[0].prob == 0)) {
                const message = buildMessageFromActions(hints, true);  // send all safe actions

                const wait = Math.max(0, (CYCLE_DELAY - solverDuration));

                setTimeout(function () { sendActionsMessage(message) }, wait);

            } else if (hints.length > 0 && acceptGuessesCheckBox.checked) { // if we are accepting guesses

                const message = buildMessageFromActions([hints[0]], false); // if we are guessing send only the first guess

                const wait = Math.max(0, (CYCLE_DELAY - solverDuration));

                setTimeout(function () { sendActionsMessage(message) }, wait);

            } else {
                document.getElementById("canvas").style.cursor = "default";
                canvasLocked = false;
            }
        } else {
            document.getElementById("canvas").style.cursor = "default";
            canvasLocked = false;
         }

    } else {
        canvasLocked = false;
        window.requestAnimationFrame(() => renderHints(false, false));  // clear the hints overlay
        document.getElementById("canvas").style.cursor = "default";
        showMessage("The solver is not running. Press the 'Analyse' button to see the solver's suggested move.");
    }

}

async function startSolver() {
    if (board.isGameover()) {
        console.log("The game is over - nothing to solve");
        return;
    }

    if (canvasLocked) {
        console.log("The canvas is logically locked");
        return;
    }

    canvasLocked = true;
    await handleSolver(Date.now(), board.id);
    if (!board.isStarted()) {
        board.setStarted();
    }
}

// send a JSON message to the server asking it to kill the game
async function callKillGame(id) {

    const message = { "id": id };

    const outbound = JSON.stringify(message);
    console.log("==> " + outbound);

    // either client side or server side
    let reply;
    if (PLAY_CLIENT_SIDE) {
        reply = killGame(message);   
    } else {
        const json_data = await fetch("/kill", {
            method: "POST",
            body: outbound,
            headers: new Headers({
                "Content-Type": "application/json"
            })
        });
        reply = await json_data.json();
    }

    console.log("<== " + JSON.stringify(reply));

}

// generic function to make a div dragable (https://www.w3schools.com/howto/howto_js_draggable.asp)
function dragElement(elmnt) {
    let deltaX = 0, deltaY = 0, prevX = 0, prevY = 0;
    let box = document.getElementById(elmnt.id + "Box");
    if (document.getElementById(elmnt.id + "Header")) {
        // if present, the header is where you move the DIV from:
        document.getElementById(elmnt.id + "Header").onmousedown = dragMouseDown;
    } else {
        // otherwise, move the DIV from anywhere inside the DIV:
        elmnt.onmousedown = dragMouseDown;
    }

    function dragMouseDown(e) {
        //e = e || window.event;
        e.preventDefault();
        // get the mouse cursor position at startup:
        prevX = e.screenX;
        prevY = e.screenY;
        //console.log("Pos3=" + pos3 + ", Pos4=" + pos4);
        document.onmouseup = closeDragElement;
        // call a function whenever the cursor moves:
        document.onmousemove = elementDrag;
    }

    function elementDrag(e) {
        //e = e || window.event;
        e.preventDefault();
        // calculate the new cursor position:
        deltaX = e.screenX - prevX;
        deltaY = e.screenY - prevY;
        //console.log("ScreenX=" + e.screenX + ", ScreenY=" + e.screenY + ", DeltaX=" + deltaX + ", DeltaY=" + deltaY);
        prevX = e.screenX;
        prevY = e.screenY;
        // set the element's new position:
        box.style.top = (box.offsetTop + deltaY) + "px";
        box.style.left = (box.offsetLeft + deltaX) + "px";

    }

    function closeDragElement() {
        // stop moving when mouse button is released:

        //console.log("Top=" + box.style.top + ", offsetTop=" + box.offsetTop + ", DeltaX=" + deltaX + ", DeltaY=" + deltaY);
        if (box.offsetTop < 0) {
            box.style.top = "0px";
        }
        if (box.offsetLeft < 0) {
            box.style.left = "0px";
        }
        document.onmouseup = null;
        document.onmousemove = null;
    }
}

// load an image 
function load_image(image_path) {
    const image = new Image();
    image.addEventListener('load', function () {

        console.log("An image has loaded: " + image_path);
        imagesLoaded++;
        if (imagesLoaded == images.length + led_images.length) {
            startup();
        }

    }, false);
    image.src = image_path;
    return image;
}

function load_images() {

    console.log('Loading images...');

    for (let i = 0; i <= 8; i++) {
        const file_path = "resources/images/" + i.toString() + ".png";
        images.push(load_image(file_path));
        const led_path = "resources/images/led" + i.toString() + ".svg";
        led_images.push(load_image(led_path));
    }

    led_images.push(load_image("resources/images/led9.svg"));
    led_images.push(load_image("resources/images/led-.svg"));

    images.push(load_image("resources/images/bomb.png"));
    images.push(load_image("resources/images/facingDown.png"));
    images.push(load_image("resources/images/flagged.png"));
    images.push(load_image("resources/images/flaggedWrong.png"));
    images.push(load_image("resources/images/exploded.png"));
    images.push(load_image("resources/images/skull.png"));
    images.push(load_image("resources/images/start.png"));

    for (let i = -7; i <= -1; i++) {
        const file_path = "resources/images/" + i.toString() + ".png";
        images.push(load_image(file_path));
    }

    console.log(images.length + ' Images Loaded');

}

// Convert the b and m url parameters into an array holding the board definition
function interpretBMParms(b, m) {

    let mines = [];
    let flags = [];
    let revealed = [];

    let w;
    let h;

    switch (b) {
        case '1':
            w = 9;
            h = 9;
            break;
        case '2':
            w = 16;
            h = 16;
            break;
        case '3':
            w = 30;
            h = 16;
            break;
        default:
            w = parseInt(b.substring(0, b.length / 2));
            h = parseInt(b.substring(b.length / 2, b.length));
            break;
    }

    mines.push(w);
    mines.push(h);
    mines.push(0);  // this should be the mine count, but we don't know it yet

    let x = 0;
    let y = 0;
    let mc = 0;

    allDone: for (let i = 0; i < m.length; i++) {

        const value = parseInt(m.charAt(i), 32);

        let mask = 16;
        // this value holds info about the next 5 tiles
        for (let j = 0; j < 5; j++) {

            if (value & mask) {
                mines.push(x);
                mines.push(y);
                mc++;
            }

            mask = mask >> 1;  // right shift 1 bit

            x++;
            if (x >= w) {
                x = 0;
                y++;
            }
            if (y >= h) {
                break allDone;
            }
        }

    }

    // now populate the mine count
    mines[2] = mc;

    console.log(mines);
    console.log(flags);
    console.log(revealed);

    return [mines, flags, revealed];
    
}

function setURLParms(parm, value) {

    if (value == null || value == "") {
        urlParams.delete(parm);
    } else {
        urlParams.set(parm, value);
    }
   
    window.history.replaceState(null, null, "index.html?" + urlParams.toString());
}

function sendToLlama() {

    if (exportParms == null) {
        return;
    }
    const url = "https://llamasweeper.com/#/game/zini-explorer" + exportParms;

    window.open(url, "_blank");

}

function sendToPtta() {

    if (exportParms == null) {
        return;
    }
    const url = "https://pttacgfans.github.io/Minesweeper-ZiNi-Calculator/" + exportParms;

    window.open(url, "_blank");
}

function showMessage(text) {
    messageLine.innerHTML = text;
    messageLineBottom.innerHTML = text;
}

function prefixMessage(text) {
    if (messageLine.innerHTML != "") {
        showMessage(text + " - " + messageLine.innerHTML);
    } else {
        showMessage(text);
    }
    
}