/**
 * 
 */
"use strict";

const OFFSETS = [[2, 0], [-2, 0], [0, 2], [0, -2]];
const OFFSETS_ALL = [[2, -2], [2, -1], [2, 0], [2, 1], [2, 2], [-2, -2], [-2, -1], [-2, 0], [-2, 1], [-2, 2], [-1, 2], [0, 2], [1, 2], [-1, -2], [0, -2], [1, -2]];

//const HARD_CUT_OFF = 0.90;        // cutoff for considering on edge possibilities below the best probability

const SELECTION_THRESHOLD1 = 0.1;
const SELECTION_THRESHOLD2 = 0.2;

const OFF_EDGE_THRESHOLD = 0.95;  // 0.95 when to include possibilities off the edge
const PROGRESS_CONTRIBUTION = 0.2;  // how much progress counts towards the final score

const USE_HIGH_DENSITY_STRATEGY = false;  // I think "secondary safety" generally works better than "solution space reduction"

const PLAY_STYLE_FLAGS = 1;
const PLAY_STYLE_NOFLAGS = 2;
const PLAY_STYLE_EFFICIENCY = 3;
const PLAY_STYLE_NOFLAGS_EFFICIENCY = 4;

class SolverGlobal {

    static PRUNE_GUESSES = true;                      // Determines whether calculations continue after the tile can no longer be the best
    static EARLY_FIFTY_FIFTY_CHECKING = true;         // Determines whether 50/50 checking is done when there are safe tiles
    static CALCULATE_LONG_TERM_SAFETY = true;         // Switches 50/50 influence processing on or off, also most pseudo-50/50 detection
    static REUSE_BRUTE_FORCE_ANALYSIS = false;        // Keeps track of the best path to victory and follows it rather than doing a full recalculation
}

// solver entry point
async function solver(board, options) {

    // when initialising create some entry points to functions needed from outside
    if (board == null) {
        console.log("Solver Initialisation request received");
        solver.countSolutions = countSolutions;
        solver.runProbabilityEngine = runProbabilityEngine;
        solver.calculateValueProbability = calculateValueProbability;
        return;
    }

    if (options.verbose == null) {
        options.verbose = true;
        writeToConsole("WARNING: Verbose parameter not received by the solver, setting verbose = true");
    }

    if (options.playStyle == null) {
        writeToConsole("WARNING: playstyle parameter not received by the solver, setting play style to flagging");
        options.playStyle = PLAY_STYLE_FLAGS;
    }

    // this is used to disable all the advanced stuff like BFDA and tie-break
    if (options.advancedGuessing == null) {
        options.advancedGuessing = true;
    }

    // this is used to force a probability engine search
    if (options.fullProbability == null) {
        options.fullProbability = false;
    }

    // this is used to stop the guess heuristic from pruning results
    // has an impact on the processing speed
    if (options.guessPruning == null) {
        options.guessPruning = SolverGlobal.PRUNE_GUESSES;
    } else {
        options.guessPruning = options.guessPruning || SolverGlobal.PRUNE_GUESSES;
    }

    // this is used when using the solver to create a no-guessing board
    if (options.noGuessingMode == null) {
        options.noGuessingMode = false;
    }

    // if the option isn't set then default to false
    if (options.fullBFDA == null) {
        options.fullBFDA = false;
    }

    if (!options.guessPruning) {
        console.log("WARNING: The Guessing processing has pruning turned off, this will impact performance");
    }

    // a bit of a bodge this variable is used as a global
    let fillerTiles = [];   // this is used by the no-guess board generator 

    let noMoves = 0;
    let cleanActions = [];  // these are the actions to take
    const otherActions = [];    // this is other Actions of interest

    //if (options.calculateZeros != null && options.calculateZeros) {
    //    calculateValueProbability(board, 0);
    //}

    // allow the solver to bring back no moves 5 times. No moves is possible when playing no-flags 
    let clearReturned = false;
    while (noMoves < 5 && !clearReturned) {

        // clear down the moves
        cleanActions.length = 0;
        otherActions.length = 0;

        noMoves++;
        const actions = await doSolve(board, options);  // look for solutions
        //console.log(actions);

        cleanActions = actions;
        /*
        if (options.playStyle == PLAY_STYLE_EFFICIENCY || options.playStyle == PLAY_STYLE_NOFLAGS_EFFICIENCY) {
            cleanActions = actions;
 
            // find all the other actions which could be played
            top: for (let tile of board.tiles) {
                if (!tile.isCovered()) {
                    continue;
                }

                // ignore actions which are the primary actions
                for (let action of actions) {
                    if (tile.x == action.x && tile.y == action.y) {
                        //console.log(tile.asText() + " is a primary action");
                        continue top;
                    }
                }
                //console.log(tile.asText() + " mine=" + tile.isSolverFoundBomb() + ", flagged=" + tile.isFlagged() + ", probability=" + tile.probability);
                if (tile.isSolverFoundBomb() && !tile.isFlagged()) {
                    otherActions.push(new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG));
                } else if (tile.probability == 1) {
                    otherActions.push(new Action(tile.getX(), tile.getY(), 1, ACTION_CLEAR));
                }
            }

        } else {
            for (let i = 0; i < actions.length; i++) {

                const action = actions[i];

                if (action.action == ACTION_FLAG) {   // if a request to flag
 
                    const tile = board.getTileXY(action.x, action.y);
                    if (!tile.isFlagged()) {   // only accept the flag action if the tile isn't already flagged
                        if (options.playStyle == PLAY_STYLE_FLAGS) {  // if we are flagging
                            cleanActions.push(action);
                        } else {
                            otherActions.push(action);
                        }
                    }
                } else {
                    cleanActions.push(action);
                }
            }
        }
        */

        // only pass back the result if we have a clear or a chord.
        // Otherwise try again with the flags we've discovered
        // this allows pseudo and brute force to work correctly
        for (const action of cleanActions) {
            if (action.action == ACTION_CLEAR || action.action == ACTION_CHORD) {
                clearReturned = true;
            }
        }

        // don't worry about there being a clear for generating an NG board
        if (options.noGuessingMode) {
            clearReturned = true;
        }
    }

    let bestSafety = 0;
    for (const action of cleanActions) {
        bestSafety = action.prob;
        break;
    }

    // if we are flagging then add the flags into the next playable actions
    // unless we are making a guess
    if (options.playStyle == PLAY_STYLE_FLAGS && bestSafety == 1) {
        for (const tile of board.unflaggedMines) {
            cleanActions.push(new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG));
        }
    }

    board.nextMoves = cleanActions;

    const reply = {};
    reply.actions = cleanActions;
    reply.fillers = fillerTiles;
    reply.other = otherActions;

    return reply;

    // **** functions below here ****

    // this finds the best moves 
    async function doSolve(board, options) {

        // reset the results stored on the board
        board.reset();

        // find all the tiles which are revealed and have un-revealed / un-flagged adjacent squares
        let startTile = null;
        const allCoveredTiles = [];
        const witnesses = [];
        const witnessed = [];
        const unflaggedMines = [];

        let minesLeft = board.num_bombs;
        let squaresLeft = 0;

        let deadTiles = [];  // used to hold the tiles which have been determined to be dead by either the probability engine or deep analysis

        const risky3BVRevealed = new Set();  // use a map to deduplicate the tiles
        const work = new Set();  // use a map to deduplicate the witnessed tiles

        showMessage("Thinking...");

        for (let i = 0; i < board.tiles.length; i++) {

            const tile = board.getTile(i);

            tile.clearHint();  // clear any previous hints

            if (tile.isSolverFoundBomb()) {
                minesLeft--;
                tile.setProbability(0);
                if (!tile.isFlagged()) {
                    unflaggedMines.push(tile);
                }
                continue;  // if the tile is a mine then nothing to consider
            } else if (tile.isCovered()) {
                squaresLeft++;
                allCoveredTiles.push(tile);
                if (tile.is_start) {
                    //startTile = tile;
                }
                continue;  // if the tile hasn't been revealed yet then nothing to consider
            }

            const adjTiles = board.getAdjacent(tile);

            let needsWork = false;
            let adjacentToZero = false;
            for (let j = 0; j < adjTiles.length; j++) {
                const adjTile = adjTiles[j];
                if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) {
                    needsWork = true;
                    work.add(adjTile.index);
                }
                if (!adjTile.isCovered() && !adjTile.isSolverFoundBomb() && adjTile.getValue() == 0) {
                    adjacentToZero = true;
                }
            }

            if (needsWork) {  // the witness still has some unrevealed adjacent tiles
                witnesses.push(tile);
                if (!adjacentToZero) {  // the witness is not next to a zero, i.e. can't have been revealed by a zero being clicked
                    //writeToConsole(tile.asText() + " is revealed and not next to a zero");
                    risky3BVRevealed.add(tile.index);
                }
            }
        }

        // generate an array of tiles from the map
        for (let index of work) {
            const tile = board.getTile(index);
            tile.setOnEdge(true);
            witnessed.push(tile);
        }

        board.setHighDensity(squaresLeft, minesLeft);

        writeToConsole("tiles left = " + squaresLeft);
        writeToConsole("mines left = " + minesLeft);
        writeToConsole("Witnesses  = " + witnesses.length);
        writeToConsole("Witnessed  = " + witnessed.length);

        let result = [];

        // if we are in flagged mode then flag any known mines currently unflagged
        //if (options.playStyle != PLAY_STYLE_EFFICIENCY && options.playStyle != PLAY_STYLE_NOFLAGS_EFFICIENCY) {
            for (let tile of unflaggedMines) {
                //if (options.playStyle == PLAY_STYLE_FLAGS) {
                //    result.push(new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG));
                //}
                board.unflaggedMines.push(tile);
            }
        //}

        // if there are no mines left to find the everything else is to be cleared
        if (minesLeft == 0) {
            for (let i = 0; i < allCoveredTiles.length; i++) {
                const tile = allCoveredTiles[i];

                tile.setProbability(1);
                tile.isSafe = true;

                result.push(new Action(tile.getX(), tile.getY(), 1, ACTION_CLEAR));

                board.safeTiles.push(tile);
            }

            showMessage("No mines left to find, all the remaining tiles are safe");
            return new EfficiencyHelper(board, witnesses, witnessed, result, options.playStyle, null, allCoveredTiles, risky3BVRevealed, options).process();

        }

        // there are no safe tiles left to find everything is a mine
        if (minesLeft == squaresLeft) {
            for (let i = 0; i < allCoveredTiles.length; i++) {
                const tile = allCoveredTiles[i];

                tile.setProbability(0);
                //result.push(new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG));

                board.unflaggedMines.push(tile);
            }
            showMessage("No safe tiles left to find, all the remaining tiles are mines");
            return result;
        }

        const oldMineCount = result.length;

        // add any trivial moves we've found
        if (options.fullProbability || options.playStyle == PLAY_STYLE_EFFICIENCY || options.playStyle == PLAY_STYLE_NOFLAGS_EFFICIENCY) {
            writeToConsole("Skipping trivial analysis since Probability Engine analysis is required")
        } else {
            result.push(...trivial_actions(board, witnesses));
        }
 
        if (result.length > oldMineCount) {
            showMessage("Found " + result.length + " trivial safe moves");
            return result;
            /*
            if (options.playStyle != PLAY_STYLE_FLAGS) {
                var mineFound = false;
                var noFlagResult = [];
                for (var i = 0; i < result.length; i++) {

                    var action = result[i];

                    if (action.prob == 0) {   // zero safe probability == mine
                        mineFound = true;
                    } else {   // otherwise we're trying to clear
                        noFlagResult.push(action);
                    }
                }
                if (options.playStyle == PLAY_STYLE_NOFLAGS) {  // flag free but not efficiency, send the clears
                    return noFlagResult;
                } else if (mineFound) { // if we are playing for efficiency and a mine was found then we can't continue. send nothing and try again
                    return [];
                }
                // if we are playing for efficiency and a mine wasn't found then go on to do the probability engine - this gets us all the possible clears and mines
                result = [];  // clear down any actions we found  trivially
                //return new EfficiencyHelper(board, witnesses, noFlagResult).process();
            } else {
                return result;
            }
            */
        }

        const pe = new ProbabilityEngine(board, witnesses, witnessed, squaresLeft, minesLeft, options);

        if (pe.validWeb) {
            pe.process();

        } else {
            writeToConsole("The probability engine is unable to run.", true);
            showMessage("The probability engine is unable to run.");
            return result;
        }

        writeToConsole("Probability Engine took " + pe.duration + " milliseconds to complete");

        if (pe.finalSolutionCount == 0) {
            writeToConsole("The board is in an invalid state", true);
            showMessage("The board is in an invalid state");
            return result;
        }

        // if we need to calculate zeros then do so
        // if we are playing NF efficiency then we'll do this any way as part of that processing
        if (options.calculateZeros != null && options.calculateZeros && options.playStyle != PLAY_STYLE_NOFLAGS_EFFICIENCY) {
            calculateValueProbability(board, 0, pe);
            options.calculateZeros = false;
        }

        // If we have a full analysis then set the probabilities on the tile tooltips
        if (pe.fullAnalysis) {

            // allCoveredTiles is all the tiles still covered, but not already determined to be a mine.
            for (const tile of allCoveredTiles) {

                if (tile.isCovered()) {
                    const safety = pe.getProbability(tile);

                    tile.setProbability(safety);

                    if (safety == 1) {
                        board.safeTiles.push(tile);
                        tile.isSafe = true;
                    } else if (safety == 0 && !tile.isFlagged()) {
                        tile.setProbability(0);
                        board.unflaggedMines.push(tile);
                    }
                }
            }

            // all tiles are either dead or mines. At least one tile should not be a mine, or the game is finished.  
            if (pe.bestProbability == 0) {

                writeToConsole("All tiles are either dead or mines");

                // find the first non mine dead tile
                for (let deadTile of pe.deadTiles) {
                    if (deadTile.probability != 0) {
                        const action = new Action(deadTile.getX(), deadTile.getY(), deadTile.probability, ACTION_CLEAR);
                        action.dead = true;
                        result.push(action);
                        showMessage("All tiles are dead, try tile " + deadTile.asText() + "." + formatSolutions(pe.finalSolutionsCount));
                        break;
                    }
                }

                if (result.length == 0) {
                    showMessage("Only mines remain." + formatSolutions(pe.finalSolutionsCount));
                }

                // pass back all the discovered mines
                //for (let tile of pe.minesFound) {   // place each found flag
                //    const action = new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG);
                //    result.push(action);
                //}

                return addDeadTiles(result, pe.deadTiles, pe.minesFound, board);
            }

        }

        // if we have already got a brute force then follow that path
        if (board.bestTree != null) {
            if (SolverGlobal.REUSE_BRUTE_FORCE_ANALYSIS) {
                const bestTile = board.bestTree.getBestMove(pe.finalSolutionsCount);
                if (bestTile != null) {
                    writeToConsole("Best tile is " + bestTile.asText());
                    showMessage("Best follow up move is " + bestTile.asText() + " with " + (bestTile.winRate * 100).toFixed(2) + "% win rate." + formatSolutions(pe.finalSolutionsCount));

                    let safety = pe.getProbability(bestTile);
                    const action = new Action(bestTile.getX(), bestTile.getY(), safety, ACTION_CLEAR);
                    result.push(action);

                    return addDeadTiles(result, pe.deadTiles, pe.minesFound, board);
                } else {
                    writeToConsole("No entry found in the Brute force analysis winning tree");
                }
            } else {
                writeToConsole("REUSE_BRUTE_FORCE_ANALYSIS is set to false, winning path is not being re-used");
            }
        }

        // if the tiles off the edge are definitely safe then clear them all
        let offEdgeAllSafe = false;
        let offEdgeSafeCount = 0;
        if (pe.offEdgeProbability == 1) {
            const edgeSet = new Set();  // build a set containing all the on edge tiles
            for (let i = 0; i < witnessed.length; i++) {
                edgeSet.add(witnessed[i].index);
            }
            // any tiles not on the edge can be cleared
            for (let i = 0; i < allCoveredTiles.length; i++) {
                const tile = allCoveredTiles[i];
                if (!edgeSet.has(tile.index)) {
                    offEdgeSafeCount++;
                    result.push(new Action(tile.getX(), tile.getY(), 1, ACTION_CLEAR));
                }
            }

            if (result.length > 0) {
                //writeToConsole("The solver has determined all floating tiles must be safe");
                offEdgeAllSafe = true;
            }

        } else if (pe.offEdgeProbability == 0 && pe.fullAnalysis) {  
            //writeToConsole("The Solver has determined all floating tiles must be mines");
            const edgeSet = new Set();  // build a set containing all the on edge tiles
            for (let i = 0; i < witnessed.length; i++) {
                edgeSet.add(witnessed[i].index);
            }
            // any tiles not on the edge are a mine
            for (let i = 0; i < allCoveredTiles.length; i++) {
                const tile = allCoveredTiles[i];
                if (!edgeSet.has(tile.index) && !tile.isFlagged()) {
                    pe.minesFound.push(tile)
                }
            }
        }

        // have we found any local clears which we can use or everything off the edge is safe
        if (pe.localClears.length > 0 || offEdgeAllSafe || startTile != null) {
            for (let tile of pe.localClears) {   // place each local clear into an action
                tile.setProbability(1);
                const action = new Action(tile.getX(), tile.getY(), 1, ACTION_CLEAR);
                result.push(action);
            }

            // identify each discovered mine to help the efficiency processing
            for (let tile of pe.minesFound) {   
                //tile.setProbability(0);
                tile.setFoundBomb();
                //if (options.playStyle == PLAY_STYLE_FLAGS) {
                //    const action = new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG);
                //    result.push(action);
                //}
            }

            let totalSafe = pe.localClears.length + offEdgeSafeCount;
            if (startTile != null) {
                startTile.setProbability(1);
                const action = new Action(startTile.getX(), startTile.getY(), 1, ACTION_CLEAR);
                result.push(action);
                totalSafe++;
            }
            showMessage("Found " + totalSafe + " safe tiles." + formatSolutions(pe.finalSolutionsCount));
            result = new EfficiencyHelper(board, witnesses, witnessed, result, options.playStyle, pe, allCoveredTiles, risky3BVRevealed, options).process()

            if (!options.noGuessingMode) {
                // See if there are any unavoidable 2 tile 50/50 guesses 
                if (SolverGlobal.EARLY_FIFTY_FIFTY_CHECKING && !options.hardcore && minesLeft > 0) {
                    //const unavoidable5050a = pe.checkForUnavoidable5050();
                    let unavoidable5050a;
                    if (options.playStyle == PLAY_STYLE_EFFICIENCY || options.playStyle == PLAY_STYLE_NOFLAGS_EFFICIENCY) {
                        unavoidable5050a = pe.checkForUnavoidable5050();
                    } else {
                        unavoidable5050a = pe.checkForUnavoidable5050OrPseudo();
                    }

                    if (unavoidable5050a != null) {

                        const actions = [];
                        for (const tile of unavoidable5050a) {
                            // Check if the pseudo 50/50 isn't resolved by the local clears
                            if (tile.probability != 0 && tile.probability != 1) {
                                actions.push(new Action(tile.getX(), tile.getY(), tile.probability, ACTION_CLEAR));
                            }
                        }

                        if (actions.length != 0) {
                            const returnActions = tieBreak(pe, actions, null, null, false);

                            /*
                            const recommended = returnActions[0];
                            //result.unshift(...returnActions);

                            result = [];
                            result.push(...returnActions);
                            */

                            const recommended = seperateTiebreakResult(board, returnActions);
                            result = [recommended];

                            if (recommended.prob == 0.5) {
                                showMessage("Tile " + recommended.asText() + " is an unavoidable 50/50 guess." + formatSolutions(pe.finalSolutionsCount));
                            } else {
                                showMessage("Tile " + recommended.asText() + " is an unavoidable 50/50 guess, or safe." + formatSolutions(pe.finalSolutionsCount));
                            }

                            // combine the dead tiles from the probability engine and the unavoidable 5050s
                            for (let deadTile of pe.deadTiles) {
                                let found = false;
                                for (let returnAction of returnActions) {
                                    if (deadTile.isEqual(returnAction)) {
                                        found = true;
                                        break;
                                    }
                                }
                                if (!found) {
                                    deadTiles.push(deadTile);
                                }
                            }

                            return addDeadTiles(result, deadTiles, pe.minesFound, board);
                        }
                    }
                }
                result = addDeadTiles(result, pe.getDeadTiles(), pe.minesFound, board);
            }

            return result;
        } 

        /*
        for (let tile of pe.minesFound) {   // place each found flag
            tile.setProbability(0);
            //tile.setFoundBomb();
            //if (options.playStyle == PLAY_STYLE_FLAGS) {
                const action = new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG);
                result.push(action);
            //}
        }
        */

        // if we've found some mines but not any safe tiles then return what we know
        if (pe.bestProbability < 1 && pe.minesFound.length > 0) {
            writeToConsole("Returning mines only result");
            //for (let tile of pe.minesFound) {   // place each found flag
            //    tile.setProbability(0);
            //    tile.setFoundBomb();
            //}
            return addDeadTiles(result, pe.deadTiles, pe.minesFound, board);
        }

        // this is part of the no-guessing board creation logic
        if (pe.bestProbability < 1 && options.noGuessingMode) {
            if (pe.bestOnEdgeProbability >= pe.offEdgeProbability) {
                //result.push(...pe.getBestCandidates(pe.bestOnEdgeProbability));  // get best options
                result.push(...pe.getBestCandidates(SELECTION_THRESHOLD1, SELECTION_THRESHOLD2));  // get best options
            } else {
                writeToConsole("Floating tiles are safest, off edge safety = " + pe.offEdgeProbability + ", on edge safety = " + pe.bestOnEdgeProbability, true);
                const bestGuessTile = offEdgeGuess(board, witnessed);
                result.push(new Action(bestGuessTile.getX(), bestGuessTile.getY(), pe.offEdgeProbability), ACTION_CLEAR);
            }

            // find some witnesses which can be adjusted to remove the guessing
            findBalancingCorrections(pe);

            return addDeadTiles(result, [], pe.minesFound, board);
        }



        // if we aren't allowing advanced guessing then stop here
        if (!options.advancedGuessing) {
            writeToConsole("Advanced guessing is turned off so exiting the solver after the probability engine");
            showMessage("Press 'Analyse' for advanced guessing");
            return addDeadTiles(result, pe.getDeadTiles(), pe.minesFound, board);
        }

        /*
        // See if there are any unavoidable 2 tile 50/50 guesses 
        if (pe.bestOnEdgeProbability != 1 && minesLeft > 0) {
            //const unavoidable5050a = pe.checkForUnavoidable5050();
            const unavoidable5050a = pe.checkForUnavoidable5050OrPseudo();
            if (unavoidable5050a != null) {

                const actions = [];
                for (const tile of unavoidable5050a) {
                    actions.push(new Action(tile.getX(), tile.getY(), tile.probability, ACTION_CLEAR));
                }

                const returnActions = tieBreak(pe, actions, null, null, false);

                const recommended = returnActions[0];
                result.push(recommended);
                if (recommended.prob == 0.5) {
                    showMessage(recommended.asText() + " is an unavoidable 50/50 guess." + formatSolutions(pe.finalSolutionsCount));
                } else {
                    showMessage(recommended.asText() + " is an unavoidable 50/50 guess, or safe." + formatSolutions(pe.finalSolutionsCount));
                }
                
                return addDeadTiles(result, pe.getDeadTiles());

                //result.push(new Action(unavoidable5050a.getX(), unavoidable5050a.getY(), unavoidable5050a.probability, ACTION_CLEAR));
                //showMessage(unavoidable5050a.asText() + " is an unavoidable 50/50 guess." + formatSolutions(pe.finalSolutionsCount));
                //return addDeadTiles(result, pe.getDeadTiles());


            }
        }
        */

        // if we are playing NF efficiency then do that processing rather than normal best guess processing
        if (options.playStyle == PLAY_STYLE_NOFLAGS_EFFICIENCY) {
            writeToConsole("Doing NF efficiency logic rather than best guess logic");
            showMessage("");
            const resultEff = new EfficiencyHelper(board, witnesses, witnessed, result, options.playStyle, pe, allCoveredTiles, risky3BVRevealed, options).process();
            if (resultEff.length > 0) {
                return resultEff;
            }
        }

        // if we have an isolated edge process that
        if (pe.bestProbability < 1 && pe.isolatedEdgeBruteForce != null) {

            const solutionCount = pe.isolatedEdgeBruteForce.crunch();

            writeToConsole("Solutions found by brute force for the forced guess " + solutionCount);

            const bfda = new BruteForceAnalysis(pe.isolatedEdgeBruteForce.allSolutions, pe.isolatedEdgeBruteForce.iterator.tiles, 1000, options.verbose);  // the tiles and the solutions need to be in sync

            await bfda.process();

            // if the brute force deep analysis completed then use the results
            if (bfda.completed) {
                // if they aren't all dead then send the best guess
                if (!bfda.allTilesDead()) {
                    const nextmove = bfda.getNextMove();
                    result.push(nextmove);

                    // also return all options with the best win rate
                    board.considered = bfda.allOtherBestTiles;

                    var winChanceText = (bfda.winChance * 100).toFixed(2);
                    //showMessage("Tile " + nextmove.asText()  + " has a " + winChanceText + "% chance to solve the forced guess." + formatSolutions(pe.finalSolutionsCount));

                    let msg;
                    if (board.considered.length != 0) {
                        msg = "Tile " + nextmove.asText() + " (along with " + board.considered.length + " others) has a " + winChanceText + "% chance to solve the forced guess.";
                    } else {
                        msg = "Tile " + nextmove.asText() + " has a " + winChanceText + "% chance to solve the forced guess.";
                    }
                    showMessage(msg + formatSolutions(pe.finalSolutionsCount));

                } else {  // seed 6674107430895333
                    if (bfda.bestTile != null) {
                        const action = new Action(bfda.bestTile.getX(), bfda.bestTile.getY(), pe.getProbability(bfda.bestTile), ACTION_CLEAR);
                        action.dead = true;
                        result.push(action);

                        showMessage("All the tiles in the forced guess are dead, try tile " + bfda.bestTile.asText() + "?" + formatSolutions(pe.finalSolutionsCount));
                    }
                }

                deadTiles = bfda.deadTiles;

                // combine the dead tiles from the probability engine and the isolated edge
                for (let deadTile of pe.deadTiles) {
                    let found = false;
                    for (let bfdaDead of deadTiles) {
                        if (deadTile.isEqual(bfdaDead)) {
                            found = true;
                            break;
                        }
                    }
                    if (!found) {
                        deadTiles.push(deadTile);
                    }
                }
                return addDeadTiles(result, deadTiles, pe.minesFound, board);
            }

        }

        // if we are having to guess and there are less then BFDA_THRESHOLD solutions use the brute force deep analysis...
        let bfdaThreshold;
        if (options.fullBFDA) {
            bfdaThreshold = BruteForceGlobal.ANALYSIS_BFDA_THRESHOLD;
        } else {
            bfdaThreshold = BruteForceGlobal.PLAY_BFDA_THRESHOLD;
        }

        let partialBFDA = null;
        if (pe.bestProbability < 1 && pe.finalSolutionsCount < bfdaThreshold) {

            showMessage("Determining the " + pe.finalSolutionsCount + " solutions so they can be brute forced.");
            await sleep(1);

            pe.generateIndependentWitnesses();

            const iterator = new WitnessWebIterator(pe, allCoveredTiles, -1);

            let bfdaCompleted = false;
            let bfda
            if (iterator.cycles <= BruteForceGlobal.BRUTE_FORCE_CYCLES_THRESHOLD) {
                const bruteForce = new Cruncher(board, iterator);

                const solutionCount = bruteForce.crunch();

                writeToConsole("Solutions found by brute force " + solutionCount + " after " + iterator.getIterations() + " cycles");

                bfda = new BruteForceAnalysis(bruteForce.allSolutions, iterator.tiles, 1000, options.verbose);  // the tiles and the solutions need to be in sync

                await bfda.process();

                bfdaCompleted = bfda.completed;
            } else {
                writeToConsole("Brute Force requires too many cycles - skipping BFDA: " + iterator.cycles);
            }


            // if the brute force deep analysis completed then use the results
            if (bfdaCompleted) {

                // if they aren't all dead then send the best guess
                if (!bfda.allTilesDead()) {
                    const nextmove = bfda.getNextMove();
                    result.push(nextmove);

                    // also return all options with the best win rate
                    board.considered = bfda.allOtherBestTiles;

                    deadTiles = bfda.deadTiles;
                    const winChanceText = (bfda.winChance * 100).toFixed(2);
                    let msg;
                    if (board.considered.length != 0) {
                        msg = "Tile " + nextmove.asText() + " (along with " + board.considered.length + " others) has a " + winChanceText + "% chance to win the game.";
                    } else {
                        msg = "Tile " + nextmove.asText() + " has a " + winChanceText + "% chance to win the game.";
                    }
                    showMessage(msg + formatSolutions(pe.finalSolutionsCount));

                    board.bestTree = bfda.getBestTree();
                    writeToConsole("Storing winning path with " + board.bestTree.nodes.size + " nodes");

                } else {

                    const action = new Action(bfda.bestTile.getX(), bfda.bestTile.getY(), pe.getProbability(bfda.bestTile), ACTION_CLEAR);
                    action.dead = true;
                    result.push(action);

                    showMessage("All the remaining tiles are dead, try tile " + bfda.bestTile.asText() + "?" + formatSolutions(pe.finalSolutionsCount));
                    deadTiles = allCoveredTiles;   // all the tiles are dead
                }

                return addDeadTiles(result, deadTiles, pe.minesFound, board);
            } else {
                deadTiles = pe.getDeadTiles();  // use the dead tiles from the probability engine
                partialBFDA = bfda;
            }

        } else {
            deadTiles = pe.getDeadTiles();  // use the dead tiles from the probability engine
        }

        // if we don't have a safe move and we have too many solutions for brute force then look for ...
        let ltr = null;
        if (SolverGlobal.CALCULATE_LONG_TERM_SAFETY && pe.bestOnEdgeProbability != 1 && minesLeft > 0) {

            /*
            // See if there are any unavoidable 2 tile 50/50 guesses 
            const unavoidable5050a = pe.checkForUnavoidable5050();
            if (unavoidable5050a != null) {
                result.push(new Action(unavoidable5050a.getX(), unavoidable5050a.getY(), unavoidable5050a.probability, ACTION_CLEAR));
                showMessage(unavoidable5050a.asText() + " is an unavoidable 50/50 guess." + formatSolutions(pe.finalSolutionsCount));
                return addDeadTiles(result, pe.getDeadTiles());
            }
            */

            // look for any 50/50 or safe guesses - old method
            //const unavoidable5050b = new FiftyFiftyHelper(board, pe.minesFound, options, pe.getDeadTiles(), witnessed, minesLeft).process();

            ltr = new LongTermRiskHelper(board, pe, minesLeft, options);
            const unavoidable5050b = ltr.findInfluence();
            if (unavoidable5050b.length != 0) {

                const actions = [];
                for (const tile of unavoidable5050b) {
                    actions.push(new Action(tile.getX(), tile.getY(), tile.probability, ACTION_CLEAR));
                }

                const returnActions = tieBreak(pe, actions, partialBFDA, ltr, false);

                //const recommended = returnActions[0];
                //result.push(...returnActions);

                const recommended = seperateTiebreakResult(board, returnActions);
                result = [recommended];

                if (recommended.prob == 0.5) {  // 2935898204031399
                    showMessage("Tile " + recommended.asText() + " is an unavoidable 50/50 guess." + formatSolutions(pe.finalSolutionsCount));
                } else {
                    showMessage("Tile " + recommended.asText() + " is an unavoidable 50/50 guess, or safe." + formatSolutions(pe.finalSolutionsCount));
                }
                //showMessage(recommended.asText() + " is an unavoidable 50/50 guess, or safe." + formatSolutions(pe.finalSolutionsCount));
                return addDeadTiles(result, pe.getDeadTiles(), pe.minesFound, board);
            }
        }

        // See if there are any unavoidable 2-tile 50/50 or pseudo 50/50 guesses
        if (pe.bestOnEdgeProbability != 1 && minesLeft > 0) {
            //const unavoidable5050a = pe.checkForUnavoidable5050();
            const unavoidable5050a = pe.checkForUnavoidable5050OrPseudo();
            if (unavoidable5050a != null) {

                const actions = [];
                for (const tile of unavoidable5050a) {
                    actions.push(new Action(tile.getX(), tile.getY(), tile.probability, ACTION_CLEAR));
                }

                const returnActions = tieBreak(pe, actions, partialBFDA, ltr, false);

                //const recommended = returnActions[0];
                //result.push(...returnActions);

                const recommended = seperateTiebreakResult(board, returnActions);
                result = [recommended];

                //console.log(recommended.prob);
                if (recommended.prob == 0.5) {  // 2935898204031399
                    showMessage("Tile " + recommended.asText() + " is an unavoidable 50/50 guess." + formatSolutions(pe.finalSolutionsCount));
                } else {
                    showMessage("Tile " + recommended.asText() + " is an unavoidable 50/50 guess, or safe." + formatSolutions(pe.finalSolutionsCount));
                }

                return addDeadTiles(result, pe.getDeadTiles(), pe.minesFound, board);
            }
        }

        // ... otherwise we will use the probability engines results

        result.push(...pe.getBestCandidates(SELECTION_THRESHOLD1, SELECTION_THRESHOLD2));  // get best options within this ratio of the best value

        // if the off edge tiles are within tolerance then add them to the candidates to consider as long as we don't have certain clears
        if (pe.bestOnEdgeProbability != 1 && pe.offEdgeProbability > pe.bestOnEdgeProbability * OFF_EDGE_THRESHOLD) {
            result.push(...getOffEdgeCandidates(board, pe, witnesses, allCoveredTiles));
            result.sort(function (a, b) { return b.prob - a.prob });
        }

        // if we have some good guesses on the edge
        if (result.length > 0) {

            for (let i = 0; i < deadTiles.length; i++) {
                const tile = deadTiles[i];

                writeToConsole("Tile " + tile.asText() + " is dead");
                for (let j = 0; j < result.length; j++) {
                    if (result[j].x == tile.x && result[j].y == tile.y) {
                        result[j].dead = true;
                        //found = true;
                        break;
                    }
                }
            }

            if (pe.bestProbability == 1) {
                showMessage("The probability engine has found some safe tiles." + formatSolutions(pe.finalSolutionsCount));

                 // identify where the bombs are to help the efficiency processing
                for (let tile of pe.minesFound) {
                    tile.setFoundBomb();
                    //if (options.playStyle == PLAY_STYLE_FLAGS) {
                    //    const action = new Action(tile.getX(), tile.getY(), 0, ACTION_FLAG);
                    //    result.push(action);
                    //}
                }
 
                result = new EfficiencyHelper(board, witnesses, witnessed, result, options.playStyle, pe, allCoveredTiles, risky3BVRevealed, options).process();

            } else {
 
                if (pe.duration < 50) {  // if the probability engine didn't take long then use some tie-break logic
                    let returnActions = tieBreak(pe, result, partialBFDA, ltr, SolverGlobal.CALCULATE_LONG_TERM_SAFETY);

                    const recommended = seperateTiebreakResult(board, returnActions);
                    result = [recommended];

                    if (result.length != 0) {
                        //const recommended = result[0];
                        showMessage("Guessing heuristic suggests clearing tile " + recommended.asText() + "." + formatSolutions(pe.finalSolutionsCount));
                    }
                } else {
                    showMessage("Found the safest guess using the probability engine." + formatSolutions(pe.finalSolutionsCount));
                }
            }

        } else {  // otherwise look for a guess with the least number of adjacent covered tiles (hunting zeros)
            const bestGuessTile = offEdgeGuess(board, witnessed);

            result.push(new Action(bestGuessTile.getX(), bestGuessTile.getY(), pe.offEdgeProbability), ACTION_CLEAR);

            showMessage("The best guess is off the edge." + formatSolutions(pe.finalSolutionsCount));

        }

        return addDeadTiles(result, deadTiles, pe.minesFound, board);

    }

    // used to add the dead tiles to the results
    // also used to mark the found mines
    function addDeadTiles(result, deadTiles, mines, board) {

        for (let tile of mines) {   //mark each found mine
            tile.setFoundBomb();
        }

        // identify the dead tiles
        for (let tile of deadTiles) {   // show all dead tiles 
            if (tile.probability != 0 && tile.probability != 1) {
                //const action = new Action(tile.getX(), tile.getY(), tile.probability);
                //action.dead = true;
                //result.push(action);
                board.deadTiles.push(tile);
            }
        }

        return result;

    }

    // takes the result of the tiebreak processing and splits the result into:
    // - Recommended move tile
    // - Dead tiles
    // - Also considered tiles
    function seperateTiebreakResult(board, result) {

        if (result.length == 0) {
            return;
        }

        //board.nextMoves.push(result[0]);

        for (let i = 1; i < result.length; i++) {
            let action = result[i];
            let tile = board.getTileXY(action.x, action.y);
            if (action.dead) {
                board.deadTiles.push(tile);
            } else {
                board.considered.push(tile);
            }
        }

        return result[0];

    }

    function tieBreak(pe, actions, bfda, ltr, useLtr) {

        const start = Date.now();

        writeToConsole("");
        writeToConsole("-------- Starting Best Guess Analysis --------");

        if (useLtr) {
            writeToConsole("---- Tiles with long term risk ----");
            const alreadyIncluded = new Set();
            for (let action of actions) {
                alreadyIncluded.add(board.getTileXY(action.x, action.y));
            }
 
            //const extraTiles = ltr.getInfluencedTiles(pe.bestProbability * 0.9);
            const extraTiles = ltr.getInfluencedTiles(pe.bestProbability - SELECTION_THRESHOLD1);
            for (let tile of extraTiles) {
                if (alreadyIncluded.has(tile)) {
                    writeToConsole(tile.asText() + " is already in the list of candidates to be analysed");
                } else {
                    alreadyIncluded.add(tile);
                    actions.push(new Action(tile.getX(), tile.getY(), pe.getProbability(tile), ACTION_CLEAR));
                    writeToConsole("Tile " + tile.asText() + " added to the list of candidates to be analysed");
                }
            }
            if (extraTiles.length == 0) {
                writeToConsole("- None found");
            }
        } else {
            writeToConsole("Long term risk not being considered");
        }


        writeToConsole("");

        let best;
        for (let action of actions) {

            if (action.action == ACTION_FLAG) { // ignore the action if it is a flagging request
                continue;
            }

            //fullAnalysis(pe, board, action, best);  // updates variables in the Action class

            secondarySafetyAnalysis(pe, board, action, best, ltr) // updates variables in the Action class

            if (best == null || compare(best, action) > 0) {
                writeToConsole("Tile " + action.asText() + " is now the best with score " + action.weight);
                best = action;
            }
            writeToConsole("");
        }

        if (USE_HIGH_DENSITY_STRATEGY && board.isHighDensity() ) {
            writeToConsole("Board is high density prioritise minimising solutions space");
            actions.sort(function (a, b) {

                let c = b.prob - a.prob;
                if (c != 0) {
                    return c;
                } else if (a.maxSolutions > b.maxSolutions) {
                    return 1;
                } else if (a.maxSolutions < b.maxSolutions) {
                    return -1;
                } else {
                    return b.weight - a.weight;
                }

            });
        } else {
            actions.sort(function (a, b) { return compare(a, b) });
        }

        if (bfda != null && actions.length > 0) {
            const better = bfda.checkForBetterMove(actions[0]);
            if (better != null) {
                const betterAction = new Action(better.x, better.y, better.probability, ACTION_CLEAR);
                writeToConsole("Replacing Tile " + actions[0].asText() + " with Tile " + betterAction.asText() + " because it is better from partial BFDA");
                actions = [betterAction];
            }
        }

        findAlternativeMove(actions);

        if (actions.length > 0) {
            const better = actions[0].dominatingTile;
            if (better != null) {
                for (let action of actions) {
                    if (action.x == better.x && action.y == better.y) {
                        writeToConsole("Replacing Tile " + actions[0].asText() + " with Tile " + action.asText() + " because it is likely to be dominating");
                        actions = [action];
                        break;
                    }
                }
            }
        }

        writeToConsole("Solver recommends tile " + actions[0].asText());

        writeToConsole("Best Guess analysis took " + (Date.now() - start) + " milliseconds to complete");

        return actions;

    }

    // 4139912032944127.5
    function compare(a, b) {

        // Move flag actions to the bottom
        if (a.action == ACTION_FLAG && b.action != ACTION_FLAG) {
            return 1;
        } else if (a.action != ACTION_FLAG && b.action == ACTION_FLAG) {
            return -1;
        }

        // move dead tiles to the bottom
        if (a.dead && !b.dead) {
            return 1;
        } else if (!a.dead && b.dead) {
            return -1;
        }

        // then more best score to the top
        let c = b.weight - a.weight;
        if (c != 0) {
            return c;
        } else {
            return b.expectedClears - a.expectedClears;
        }

    }

    // find a move which 1) is safer than the move given and 2) when move is safe ==> the alternative is safe
    function findAlternativeMove(actions) {

        const action = actions[0]  // the current best

        // if one of the common boxes contains a tile which has already been processed then the current tile is redundant
        for (let i = 1; i < actions.length; i++) {

            const alt = actions[i];

            if (alt.action == ACTION_FLAG) { // ignore the action if it is a flagging request
                continue;
            }

            if (alt.prob - action.prob > 0.001) {  // the alternative move is at least a bit safe than the current move
                 for (let tile of action.commonClears) {  // see if the move is in the list of common safe tiles
                    if (alt.x == tile.x && alt.y == tile.y) {
                        writeToConsole("Replacing " + action.asText() + " with " + alt.asText() + " because it dominates");

                        // switch the alternative action with the best
                        actions[0] = alt;
                        actions[i] = action;

                        return;
                    }
                }
            }
        }

        // otherwise return the order
        return;

    }

    function trivial_actions(board, witnesses) {

        const result = new Map();

        for (let i = 0; i < witnesses.length; i++) {

            const tile = witnesses[i];

            const adjTiles = board.getAdjacent(tile);

            let flags = 0
            let covered = 0;
            for (let j = 0; j < adjTiles.length; j++) {
                const adjTile = adjTiles[j];
                if (adjTile.isSolverFoundBomb()) {
                    flags++;
                } else if (adjTile.isCovered()) {
                    covered++;
                }
            }

            // if the tile has the correct number of flags then the other adjacent tiles are clear
            if (flags == tile.getValue() && covered > 0) {
                for (let j = 0; j < adjTiles.length; j++) {
                    const adjTile = adjTiles[j];
                    if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) {
                        adjTile.setProbability(1);  // definite clear
                        result.set(adjTile.index, new Action(adjTile.getX(), adjTile.getY(), 1, ACTION_CLEAR));
                    }
                }

            // if the tile has n remaining covered squares and needs n more flags then all the adjacent tiles are flags
            } else if (tile.getValue() == flags + covered && covered > 0) {
                for (let j = 0; j < adjTiles.length; j++) {
                    const adjTile = adjTiles[j];
                    if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) { // if covered, not already a known mine and isn't flagged
                        adjTile.setProbability(0);  // definite mine
                        adjTile.setFoundBomb();
                        //if (!adjTile.isFlagged()) {  // if not already flagged then flag it
                        result.set(adjTile.index, new Action(adjTile.getX(), adjTile.getY(), 0, ACTION_FLAG));
                        //}

                    }
                }
            } 

        }

        writeToConsole("Found " + result.size + " moves trivially");

        // send it back as an array
        return Array.from(result.values());

    }

    /**
     * Find the best guess off the edge when the probability engine doesn't give the best guess as on edge
     */
    function offEdgeGuess(board, witnessed) {

        const edgeSet = new Set();  // build a set containing all the on edge tiles
        for (let i = 0; i < witnessed.length; i++) {
            edgeSet.add(witnessed[i].index);
        }

        let bestGuess;
        let bestGuessCount = 9;

        for (let i = 0; i < board.tiles.length; i++) {
            const tile = board.getTile(i);

            // if we are an unrevealed square and we aren't on the edge
            // then store the location
            if (tile.isCovered() && !tile.isSolverFoundBomb() && !edgeSet.has(tile.index)) { // if the tile is covered and not on the edge

                const adjCovered = board.adjacentCoveredCount(tile);

                // if we only have isolated tiles then use this
                if (adjCovered == 0 && bestGuessCount == 9) {
                    writeToConsole(tile.asText() + " is surrounded by flags");
                    bestGuess = tile;
                }

                if (adjCovered > 0 && adjCovered < bestGuessCount) {
                    bestGuessCount = adjCovered;
                    bestGuess = tile;
                }
            }
        }

        if (bestGuess == null) {
            writeToConsole("Off edge guess has returned null!", true);
        }

        return bestGuess;

    }

    function getOffEdgeCandidates(board, pe, witnesses, allCoveredTiles) {

        writeToConsole("getting off edge candidates");

        const accepted = new Set();  // use a map to deduplicate the witnessed tiles

        // if there are only a small number of tiles off the edge then consider them all
        if (allCoveredTiles.length - pe.witnessed.length < 30) {
            for (let i = 0; i < allCoveredTiles.length; i++) {
                const workTile = allCoveredTiles[i];
                // if the tile  isn't on the edge
                if (!workTile.onEdge) {
                    accepted.add(workTile);
                }
            }

        } else {  // otherwise prioritise those most promising

            let offsets;
            if (board.isHighDensity()) {
                offsets = OFFSETS_ALL;
            } else {
                offsets = OFFSETS;
            }

            for (let i = 0; i < witnesses.length; i++) {

                const tile = witnesses[i];

                for (let j = 0; j < offsets.length; j++) {

                    const x1 = tile.x + offsets[j][0];
                    const y1 = tile.y + offsets[j][1];

                    if (x1 >= 0 && x1 < board.width && y1 >= 0 && y1 < board.height) {

                        const workTile = board.getTileXY(x1, y1);

                        //console.log(x1 + " " + y1 + " is within range, covered " + workTile.isCovered() + ", on Edge " + workTile.onEdge);
                        if (workTile.isCovered() && !workTile.isSolverFoundBomb() && !workTile.onEdge) {
                             accepted.add(workTile);
                        }
                    }

                }

            }

            for (let i = 0; i < allCoveredTiles.length; i++) {

                const workTile = allCoveredTiles[i];

                // if the tile isn't alrerady being analysed and isn't on the edge
                if (!accepted.has(workTile) && !workTile.onEdge) {

                    // see if it has a small number of free tiles around it
                    const adjCovered = board.adjacentCoveredCount(workTile);
                    if (adjCovered > 1 && adjCovered < 4) {
                        accepted.add(workTile);
                    }

                }

            }

        }

        const result = []

        // generate an array of tiles from the map
        for (let tile of accepted) {
            result.push(new Action(tile.x, tile.y, pe.offEdgeProbability, ACTION_CLEAR));
        }

        return result;

    }

    function fullAnalysis(pe, board, action, best) {

        const tile = board.getTileXY(action.x, action.y);
 
        const adjFlags = board.adjacentFoundMineCount(tile);
        const adjCovered = board.adjacentCoveredCount(tile);

        let progressSolutions = BigInt(0);
        let expectedClears = BigInt(0);
        let maxSolutions = BigInt(0);

        const probThisTile = action.prob;
        let probThisTileLeft = action.prob;  // this is used to calculate when we can prune this action

        // this is used to hold the tiles which are clears for all the possible values
        let commonClears = null;

        for (let value = adjFlags; value <= adjCovered + adjFlags; value++) {

            const progress = divideBigInt(solutions, pe.finalSolutionsCount, 6);
            const bonus = 1 + (progress + probThisTileLeft) * PROGRESS_CONTRIBUTION;
            const weight = probThisTile * bonus;

            if (best != null && weight < best.weight) {
                writeToConsole("(" + action.x + "," + action.y + ") is being pruned");
                action.weight = weight;
                action.pruned = true;

                tile.setCovered(true);   // make sure we recover the tile
                return;
            }

            tile.setValue(value);

            const work = countSolutions(board, null);

            if (work.finalSolutionsCount > 0) {  // if this is a valid board state
                if (commonClears == null) {
                    commonClears = work.getLocalClears();
                } else {
                    commonClears = andClearTiles(commonClears, work.getLocalClears());
                }

                const probThisTileValue = divideBigInt(work.finalSolutionsCount, pe.finalSolutionsCount, 6);
                probThisTileLeft = probThisTileLeft - probThisTileValue;

            }


            //totalSolutions = totalSolutions + work.finalSolutionsCount;
            if (work.clearCount > 0) {
                expectedClears = expectedClears + work.finalSolutionsCount * BigInt(work.clearCount);
                progressSolutions = progressSolutions + work.finalSolutionsCount;
            }

            if (work.finalSolutionsCount > maxSolutions) {
                maxSolutions = work.finalSolutionsCount;
            }

        }

        tile.setCovered(true);

        action.expectedClears = divideBigInt(expectedClears, pe.finalSolutionsCount, 6);

        const progress = divideBigInt(progressSolutions, pe.finalSolutionsCount, 6);

        action.progress = progress;

        action.weight = action.prob * (1 + progress * PROGRESS_CONTRIBUTION);
        action.maxSolutions = maxSolutions;
        action.commonClears = commonClears;

        tile.setProbability(action.prob, action.progress);

        writeToConsole(tile.asText() + ", progress = " + action.progress + ", weight = " + action.weight + ", expected clears = " + action.expectedClears + ", common clears = " + commonClears.length);

    }

    function countSolutions(board, notMines) {

        // find all the tiles which are revealed and have un-revealed / un-flagged adjacent squares
        const allCoveredTiles = [];
        const witnesses = [];
        const witnessed = [];

        let minesLeft = board.num_bombs;
        let squaresLeft = 0;

        const work = new Set();  // use a map to deduplicate the witnessed tiles

        for (let i = 0; i < board.tiles.length; i++) {

            const tile = board.getTile(i);

            if (tile.isSolverFoundBomb()) {
                minesLeft--;
                continue;  // if the tile is a flag then nothing to consider
            } else if (tile.isCovered()) {
                squaresLeft++;
                allCoveredTiles.push(tile);
                continue;  // if the tile hasn't been revealed yet then nothing to consider
            }

            const adjTiles = board.getAdjacent(tile);

            let needsWork = false;
            let minesFound = 0;
            for (let j = 0; j < adjTiles.length; j++) {
                const adjTile = adjTiles[j];
                if (adjTile.isSolverFoundBomb()) {
                    minesFound++;
                } else if (adjTile.isCovered()) {
                    needsWork = true;
                    work.add(adjTile.index);
                }
            }

            // if a witness needs work (still has hidden adjacent tiles) or is broken then add it to the mix
            if (needsWork || minesFound > tile.getValue()) {
                witnesses.push(tile);
            }

        }

        // generate an array of tiles from the map
        for (let index of work) {
            const tile = board.getTile(index);
            //tile.setOnEdge(true);
            witnessed.push(tile);
        }

        //console.log("tiles left = " + squaresLeft);
        //console.log("mines left = " + minesLeft);
        //console.log("Witnesses  = " + witnesses.length);
        //console.log("Witnessed  = " + witnessed.length);

        var solutionCounter = new SolutionCounter(board, witnesses, witnessed, squaresLeft, minesLeft);

        // let the solution counter know which tiles mustn't contain mines
        if (notMines != null) {
            for (let tile of notMines) {
                if (!solutionCounter.setMustBeEmpty(tile)) {
                    writeToConsole("Tile " + tile.asText() + " failed to set must be empty", true);
                }
            }
        }

        if (solutionCounter.validWeb) {
            solutionCounter.process();
        } else {
            let msg = "Reason not given";
            if (solutionCounter.invalidReasons.length > 0) {
                msg = solutionCounter.invalidReasons[0];
            }
            writeToConsole("Unable to run Solution Counter: " + false);
        }

        return solutionCounter;

    }

    function secondarySafetyAnalysis(pe, board, action, best, ltr) {

        //const progressContribution = 0.052;
        const progressContribution = 0.001;   // tiny amount to favour progress if everything else is the same

        const tile = board.getTileXY(action.x, action.y);

        const safePe = runProbabilityEngine(board, [tile], false);
        let linkedTilesCount = 0;

        let dominated = false;  // if tile 'a' being safe ==> tile 'b' & 'c' are safe and 'b' and 'c' are in the same box ==> 'b' is safer then 'a' 

        for (let box of safePe.emptyBoxes) {
            if (box.contains(tile)) { // if the tile is in this box then ignore it

            } else {
                if (box.tiles.length > 1) {

                    // if the tile wasn't safe before then it is dominated
                    for (let boxTile of box.tiles) {
                        if (pe.getProbability(boxTile) != 1) {
                            dominated = true;
                            break;
                        }
                    }
                    
                } else {
                    const targetTile = box.tiles[0];
                    let isDeadTile = false;
                    for (let deadTile of pe.deadTiles) {
                        if (targetTile.isEqual(deadTile)) {
                            isDeadTile = true;
                            break;
                        }
                    }
                    if (!isDeadTile) {
                        linkedTilesCount++;
                    }
                }
            }
        }

        writeToConsole("-------- Tile " + tile.asText() + " --------");
        writeToConsole("Tile " + tile.asText() + " has " + linkedTilesCount + " linked living tiles and dominated=" + dominated);

        // a dominated tile doesn't need any further resolution
        if (dominated) {
            action.progress = action.prob;    // progress is total
            action.weight = action.prob * (1 + action.prob * progressContribution);
            action.maxSolutions = safePe.finalSolutionsCount;
            action.commonClears = safePe.localClears;

            tile.setProbability(action.prob, action.progress, action.progress);  // a dominated tile has 100% progress

            return;
        }

        const tileBox = pe.getBox(tile);
        let safetyTally;
        if (tileBox == null) {
            safetyTally = pe.finalSolutionsCount - pe.offEdgeMineTally;
        } else {
            safetyTally = pe.finalSolutionsCount - tileBox.mineTally;
        }

        let tileInfluenceTally;
        if (ltr != null) {
            tileInfluenceTally = ltr.findTileInfluence(tile);
        } else {
            tileInfluenceTally = BigInt(0);
        }
        //console.log("Safety Tally " + safetyTally + ", tileInfluenceTally " + tileInfluenceTally);

        //const fiftyFiftyInfluenceTally = safetyTally + tileInfluenceTally;
        const fiftyFiftyInfluence = 1 + divideBigInt(tileInfluenceTally, safetyTally, 6) * 0.9;

        let solutionsWithProgess = BigInt(0);
        let expectedClears = BigInt(0);
        let maxSolutions = BigInt(0);

        let blendedSafety = 0;
        let secondarySafety = 0;
        let probThisTileLeft = action.prob;  // this is used to calculate when we can prune this action

        // this is used to hold the tiles which are clears for all the possible values
        let commonClears = null;
        let validValues = 0;

        const adjFlags = board.adjacentFoundMineCount(tile);
        const adjCovered = board.adjacentCoveredCount(tile);

        let singleSafestTile = null;
        let sameSingleSafestTile = true;

        for (let value = adjFlags; value <= adjCovered + adjFlags; value++) {

            const progress = divideBigInt(solutionsWithProgess, pe.finalSolutionsCount, 6);
            const bonus = 1 + (progress + probThisTileLeft) * progressContribution;
            const weight = (blendedSafety + probThisTileLeft * fiftyFiftyInfluence) * bonus;

            if (options.guessPruning && best != null && !best.dead && weight < best.weight) {
                writeToConsole("Tile (" + action.x + "," + action.y + ") is being pruned,  50/50 influence = " + fiftyFiftyInfluence + ", max score possible is " + weight);
                action.weight = weight;
                action.pruned = true;

                tile.setCovered(true);   // make sure we recover the tile
                return;
            }

            tile.setValue(value);

            const work = runProbabilityEngine(board, null, false);

            const clearCount = work.livingClearTile;

            if (work.finalSolutionsCount > 0) {  // if this is a valid board state

                validValues++;

                if (commonClears == null) {
                    commonClears = work.localClears;
                } else {
                    commonClears = andClearTiles(commonClears, work.localClears);
                }

                const safetyThisTileValue = divideBigInt(work.finalSolutionsCount, pe.finalSolutionsCount, 6);

                // blended safety we use to pick the best tile
                blendedSafety = blendedSafety + safetyThisTileValue * work.blendedSafety * fiftyFiftyInfluence;

                // we show the secondary safety on the tooltip
                secondarySafety = secondarySafety + safetyThisTileValue * work.bestLivingSafety;

 
                let safestTileText = "none";
                if (work.singleSafestTile == null) {  // no single safest tile, so they can't always be the same
                    sameSingleSafestTile = false;

                } else if (singleSafestTile == null) {  // the first single safest tile found
                    singleSafestTile = work.singleSafestTile;
                    safestTileText = work.singleSafestTile.asText();

                } else if (!singleSafestTile.isEqual(work.singleSafestTile)) {  // another single safest tile found, but it is different
                    sameSingleSafestTile = false;
                } else {
                    safestTileText = work.singleSafestTile.asText();
                }

                writeToConsole("Tile " + tile.asText() + " with value " + value + " Probability " + safetyThisTileValue + " ==> Safest " + work.bestLivingSafety
                    + ", Blended safety " + work.blendedSafety + ", Single safest tile: " + safestTileText + ", living clears " + clearCount);

                probThisTileLeft = probThisTileLeft - safetyThisTileValue;
             }

            //totalSolutions = totalSolutions + work.finalSolutionsCount;
            if (clearCount > 0) {
                expectedClears = expectedClears + work.finalSolutionsCount * BigInt(clearCount);

                if (clearCount > linkedTilesCount) {  // this is intended to penalise tiles which are linked to other tiles. Otherwise 2 tiles give each other all progress.
                    solutionsWithProgess = solutionsWithProgess + work.finalSolutionsCount;
                }
            }

            if (work.finalSolutionsCount > maxSolutions) {
                maxSolutions = work.finalSolutionsCount;
            }

        }

        tile.setCovered(true);

        action.expectedClears = divideBigInt(expectedClears, pe.finalSolutionsCount, 6);

        const progress = divideBigInt(solutionsWithProgess, pe.finalSolutionsCount, 6);

        action.progress = progress;

        if (validValues == 1) {
            action.dead = true;
            writeToConsole("Tile " + tile.asText() + " has only only one possible value and is being marked as dead");
        }

        if (sameSingleSafestTile) {
            writeToConsole("Tile " + singleSafestTile.asText() + " is always the safest living tile after this guess");
            if (singleSafestTile.probability > tile.probability) {
                writeToConsole("Tile " + singleSafestTile.asText() + " is also safer, so dominates " + tile.asText());
                action.dominatingTile = singleSafestTile;
            }
        }

        action.weight = blendedSafety * (1 + progress * progressContribution);
        action.maxSolutions = maxSolutions;
        action.commonClears = commonClears;

        //const realSecondarySafety = (blendedSafety / fiftyFiftyInfluence).toFixed(6);  // remove the 50/50 influence to get back to the real secondary safety

        tile.setProbability(action.prob, action.progress, secondarySafety);

        writeToConsole("Tile " + tile.asText() + ", secondary safety = " + secondarySafety + ", 50/50 influence = " + fiftyFiftyInfluence
            + ", blended safety = " + blendedSafety + ", progress = " + action.progress+ ", expected clears = " + action.expectedClears + ", always clear = " + commonClears.length + ", final score = " + action.weight);

    }

    function calculateValueProbability(board, value, pe) {

        const start = Date.now();

        let base;
        if (pe != null) {
            base = pe;
        } else {
            base = runProbabilityEngine(board, null, true);
            if (base.finalSolutionCount == 0) {
                //console.log("Board is in an invalid state");
                return;
            }
        }

        // an array of probabilities for simple cases where the tile is surrounded by n-floating tiles and nothing else.
        let simple = new Array(9).fill(-1);

        for (let i = 0; i < board.tiles.length; i++) {
            const tile = board.getTile(i);

            if (value == 0) {
               tile.zeroProbability = 0;
            }

            tile.valueProbability[value] = 0;

            // no need to analyse a bomb
            if (tile.isSolverFoundBomb()) {
                //console.log(tile.asText() + " is a mine");
                continue;
            }

            // no need to analyse a reveled tile
            if (!tile.isCovered()) {
                //console.log(tile.asText() + " is revealed");
                continue;
            }

            //tile.hasHint = true;

            // if the number of mines adjacent is > 0 then this can't be a zero
            const adjMines = board.adjacentFoundMineCount(tile);
            if (adjMines > value) {
                //console.log(tile.asText() + " is adjacent to " + adjMines + mines which is more than value " + value);
                continue;
            }

            const adjCovered = board.adjacentCoveredCount(tile);
            if (adjMines + adjCovered < value) {
                //console.log(tile.asText() + " does not have enough covered tiles to reach value " + value);
                continue;
            }

            const floating = evaluateTileForValue(board, tile, base);
            if (floating != -1 && simple[floating] != -1) {
                if (value == 0) {
                   tile.zeroProbability = simple[floating];
                }

                tile.valueProbability[value] = simple[floating];
                //console.log(tile.asText() + " has " + tile.zeroProbability + " probability being a '" + value + "' (simple)");

            } else {
                // do the work
                tile.setValue(value);
                const work = runProbabilityEngine(board, null, false);
                tile.setCovered(true);

                // if this is a valid board state
                if (work.finalSolutionsCount > 0) {
                    const valueProbability = divideBigInt(work.finalSolutionsCount, base.finalSolutionsCount, 8);
                    if (value == 0) {
                       tile.zeroProbability = valueProbability;
                    }
 
                    tile.valueProbability[value] = valueProbability;

                    //console.log(tile.asText() + " has " + valueProbability + " probability being a '" + value + "'");

                    if (floating != -1) {
                        simple[floating] = valueProbability;
                    }

                } else {
                    //console.log(tile.asText() + " can't be a '" + value + "'");
                }
            }
 
        }

        console.log("Evaluating value '" + value + "' probabilities took " + (Date.now() - start) + " milliseconds");

    }

    // Count how many adjacent tiles are 'floating tiles'. 
    // If any adjacent tiles are not floating and not mines or safe then return -1
    function evaluateTileForValue(board, tile, pe) {

        if (tile.isOnEdge()) {
            //console.log(tile.asText() + " on edge=" + tile.isOnEdge() + " = " + tile.onEdge);
            return -1;
        }

        let floating = 0;

        for (let adjTile of board.getAdjacent(tile)) {

            if (adjTile.isSolverFoundBomb()) {
                continue;
            }

            // if 100% safe still
            if (pe.getProbability(adjTile) == 1) {
                continue;
            }

            if (!adjTile.isOnEdge()) {
                floating++;
                continue;
            }

            //console.log(tile.asText() + " not mine, not safe, not flaoting");
            return -1;

        }

        //console.log(tile.asText() + " floating=" + floating);
        return floating;
    }

    function runProbabilityEngine(board, notMines, updateOnEdge) {

        // find all the tiles which are revealed and have un-revealed / un-flagged adjacent squares
        const allCoveredTiles = [];
        const witnesses = [];
        const witnessed = [];

        let minesLeft = board.num_bombs;
        let squaresLeft = 0;

        const work = new Set();  // use a map to deduplicate the witnessed tiles

        for (let i = 0; i < board.tiles.length; i++) {

            const tile = board.getTile(i);

            if (tile.isSolverFoundBomb()) {
                minesLeft--;
                continue;  // if the tile is a flag then nothing to consider
            } else if (tile.isCovered()) {
                squaresLeft++;
                allCoveredTiles.push(tile);
                continue;  // if the tile hasn't been revealed yet then nothing to consider
            }

            const adjTiles = board.getAdjacent(tile);

            let needsWork = false;
            let minesFound = 0;
            for (let j = 0; j < adjTiles.length; j++) {
                const adjTile = adjTiles[j];
                if (adjTile.isSolverFoundBomb()) {
                    minesFound++;
                } else if (adjTile.isCovered()) {
                    needsWork = true;
                    work.add(adjTile.index);
                }
            }

            // if a witness needs work (still has hidden adjacent tiles) or is broken then add it to the mix
            if (needsWork || minesFound > tile.getValue()) {
                witnesses.push(tile);
            }

        }

        // generate an array of tiles from the map
        for (let index of work) {
            const tile = board.getTile(index);
            if (updateOnEdge) {
               tile.setOnEdge(true);
            }
            witnessed.push(tile);
        }

        //console.log("tiles left = " + squaresLeft);
        //console.log("mines left = " + minesLeft);
        //console.log("Witnesses  = " + witnesses.length);
        //console.log("Witnessed  = " + witnessed.length);

        const options = {};
        options.verbose = false;
        options.playStyle = PLAY_STYLE_EFFICIENCY;  // this forces the pe to do a complete run even if local clears are found

        const pe = new ProbabilityEngine(board, witnesses, witnessed, squaresLeft, minesLeft, options);

        // let the solution counter know which tiles mustn't contain mines
        if (notMines != null) {
            for (let tile of notMines) {
                pe.setMustBeEmpty(tile);
            }
        }

        pe.process();

        return pe;

    }

    function andClearTiles(tiles1, tiles2) {

        if (tiles1.length == 0) {
            return tiles1;
        }
        if (tiles2.length == 0) {
            return tiles2;
        }

        const result = [];
        for (let tile1 of tiles1) {
            for (let tile2 of tiles2) {
                if (tile2.isEqual(tile1)) {
                    result.push(tile1);
                    break;
                }
            }
        }

        return result;

    }

    // when looking to fix a board to be no-guess, look for witnesses which can have mines added or removed to make then no longer guesses
    function findBalancingCorrections(pe) {

        const adders = [...pe.prunedWitnesses];
        adders.sort((a, b) => adderSort(a, b));

        /*
        for (let i = 0; i < adders.length; i++) {
            const boxWitness = adders[i];
            const minesToFind = boxWitness.minesToFind;
            const spacesLeft = boxWitness.tiles.length;

            console.log(boxWitness.tile.asText() + " length " + boxWitness.tiles.length + ", add " + (spacesLeft - minesToFind) + ", remove " + minesToFind);
        }
        */

        let balanced = false;

        for (let i = 0; i < adders.length; i++) {
            const boxWitness = adders[i];

            if (findBalance(boxWitness, adders)) {
                //writeToConsole("*** Balanced ***", true);
                balanced = true;
                break;
            }

        }

        if (!balanced) {
            writeToConsole("*** NOT Balanced ***", true);
            fillerTiles = [];
        }

       
    }

    function findBalance(boxWitness, adders) {

        // these are the adjustments which will allow the tile to be trivially solved
        const toRemove = boxWitness.minesToFind;
        const toAdd = boxWitness.tiles.length - toRemove;

        writeToConsole("trying to balance " + boxWitness.tile.asText() + " to Remove=" + toRemove + ", or to Add=" + toAdd, true);

        let phase2 = [];

        top: for (let balanceBox of adders) {
            if (balanceBox.tile.isEqual(boxWitness.tile)) {
                continue;
            }

            // ensure the balancing witness doesn't overlap with this one
            for (let adjTile of board.getAdjacent(balanceBox.tile)) {
                if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) {
                    if (adjTile.isAdjacent(boxWitness.tile)) {
                        continue top;
                    }
                }
            }

            const toRemove1 = balanceBox.minesToFind;
            const toAdd1 = balanceBox.tiles.length - toRemove1;

            if (toAdd1 == toRemove) {
                writeToConsole("found balance " + balanceBox.tile.asText() + " to Add=" + toAdd1, true);
                addFillings(boxWitness, false); // remove from here
                addFillings(balanceBox, true); // add to here
                return true;
            }

            if (toRemove1 == toAdd) {
                writeToConsole("found balance " + balanceBox.tile.asText() + " to Remove=" + toRemove1, true);
                addFillings(boxWitness, true); // add to here
                addFillings(balanceBox, false); // remove from here
                return true;
            }

            // not overlapping and not the current box
            phase2.push(balanceBox);

        }

        // need at least 2 tiles for this to work
        if (phase2.length < 2) {
            return false;
        }

        // try and find 2 witnesses which can balance
        writeToConsole("trying phase 2 with " + phase2.length + " tiles", true);
        for (let box1 of phase2) {

            const toRemove1 = box1.minesToFind;
            const toAdd1 = box1.tiles.length - toRemove1;

            top: for (let box2 of phase2) {

                if (box2.tile.isEqual(box1)) {
                    continue;
                }

                // ensure the balancing witness doesn't overlap with this one
                for (let adjTile of board.getAdjacent(box2.tile)) {
                    if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) {
                        if (adjTile.isAdjacent(box1.tile)) {
                            continue top;
                        }
                    }
                }

                const toRemove2 = box2.minesToFind;
                const toAdd2 = box2.tiles.length - toRemove2;

                if (toAdd1 + toAdd2 == toRemove) {
                    writeToConsole("found balance " + box1.tile.asText() + " Add=" + toAdd1 + " and " + box2.tile.asText() + " Add=" + + toAdd2, true);
                    addFillings(boxWitness, false); // remove from here
                    addFillings(box1, true); // add to here
                    addFillings(box2, true); // add to here
                    return true;
                }

                if (toAdd1 == toRemove + toRemove2) {
                    writeToConsole("found balance " + box1.tile.asText() + " Add=" + toAdd1 + " and " + box2.tile.asText() + " Remove=" + + toRemove2, true);
                    addFillings(boxWitness, false); // remove from here
                    addFillings(box1, true); // add to here
                    addFillings(box2, false); // remove to here
                    return true;
                }

                if (toAdd2 == toRemove + toRemove1) {
                    writeToConsole("found balance " + box1.tile.asText() + " Remove=" + toRemove1 + " and " + box2.tile.asText() + " Add=" + + toAdd2, true);
                    addFillings(boxWitness, false); // remove from here
                    addFillings(box1, false); // remove to here
                    addFillings(box2, true); // add to here
                    return true;
                }

                if (toRemove1 == toAdd + toAdd2) {
                    writeToConsole("found balance " + box1.tile.asText() + " to Remove=" + toRemove1 + " and " + box2.tile.asText() + " to Add=" + toAdd2, true);
                    addFillings(boxWitness, true); // add to here
                    addFillings(box1, false); // remove from here
                    addFillings(box2, true); // add from here
                    return true;
                }

                if (toRemove2 == toAdd + toAdd1) {
                    writeToConsole("found balance " + box1.tile.asText() + " to Add=" + toAdd1 + " and " + box2.tile.asText() + " to Remove=" + toRemove2, true);
                    addFillings(boxWitness, true); // add to here
                    addFillings(box1, true); // add from here
                    addFillings(box2, false); // remove from here
                    return true;

                }
                if (toRemove1 + toRemove2 == toAdd) {
                    writeToConsole("found balance " + box1.tile.asText() + " to Remove=" + toRemove1 + " and " + box2.tile.asText() + " to Remove="  + toRemove2, true);
                    addFillings(boxWitness, true); // add to here
                    addFillings(box1, false); // remove from here
                    addFillings(box2, false); // remove from here
                    return true;
                }

            }
        }
 

        return false;

    }

    /*
    function collisionSafe(tile) {

        for (var adjTile of board.getAdjacent(tile)) {
            if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) {
                for (var filler of fillerTiles) {
                    if (filler.x == adjTile.x && filler.y == adjTile.y) {
                        return false;
                    }
                }
            }
        }

        return true;
    }
    */

    function adderSort(a, b) {

        // tiles with smallest area first
        let c = a.tiles.length - b.tiles.length;

        // then by the number of mines to find
        if (c == 0) {
            c = a.minesToFind - b.minesToFind;
        }

        return c;
    }

    function addFillings(boxWitness, fill) {

        for (let adjTile of boxWitness.tiles) {
            if (adjTile.isCovered() && !adjTile.isSolverFoundBomb()) {
                const filler = new Filling(adjTile.index, adjTile.x, adjTile.y, fill);
                fillerTiles.push(filler);
                //writeToConsole(filler.asText(), true);
            }
        }


    }

    function writeToConsole(text, always) {

        if (always == null) {
            always = false;
        }

        if (options != null && options.verbose || always) {
            console.log(text);
        }

    }

}

// shared functions

function formatSolutions(count) {

    if (count > maxSolutionsDisplay) {
        let work = count;
        let index = 3;
        let power = 0;
        while (work > power10n[index * 2]) {
            work = work / power10n[index];
            power = power + index;
        }

        const value = divideBigInt(work, power10n[index], 3);
        power = power + 3;

        return " Approximately " + value + " * 10<sup>" + power + "</sup> possible solutions remain.";
    } else {
        return " " + count.toLocaleString() + " possible solutions remain.";
    }

}



function combination(mines, squares) {

    return binomialCache.getBinomial(mines, squares);
    //return BINOMIAL.generate(mines, squares);

}

const power10n = [BigInt(1), BigInt(10), BigInt(100), BigInt(1000), BigInt(10000), BigInt(100000), BigInt(1000000), BigInt(10000000), BigInt(100000000), BigInt(1000000000)];
const power10 = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000];
const maxSolutionsDisplay = BigInt("100000000000000000");

function divideBigInt(numerator, denominator, dp) {

    const work = numerator * power10n[dp] / denominator;

    const result = Number(work) / power10[dp];

    return result;
}

// location with probability of being safe
class Action {
    constructor(x, y, prob, action) {
        this.x = x;
        this.y = y;
        this.prob = prob;
        this.action = action;
        this.dead = false;
        this.pruned = false;

        // part of full analysis output, until then assume worst case 
        this.progress = 0;
        this.expectedClears = 0;
        this.weight = prob;
        this.maxSolutions = 0;
        this.commonClears = null;
        this.dominatingTile = null;

        Object.seal(this); // prevent new values being created
    }

    asText() {

        return "(" + this.x + "," + this.y + ")";

    }

}

// location with probability of being safe
class Filling {
    constructor(index, x, y, fill) {
        this.index = index;
        this.x = x;
        this.y = y;
        this.fill = fill;  // mines left to find
    }

    asText() {

        return "(" + this.x + "," + this.y + ") Fill " + this.fill;

    }

}
