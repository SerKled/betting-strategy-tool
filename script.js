// =========================
// GLOBAL STATE
// =========================
let gameMode = "baccarat";

let state = {
  level: 1,
  sublevel: false,
  bankroll: 0,
  sessionProfit: 0,
  roundProfit: 0,
  history: [],
  lastWin: null,
  mirrorSet: [],
  mirrorIndex: 0,

  bjMultiplier: 1,
  splitUsed: false,
  recoveryMode: false
};

const levelBets = {
  1:1,2:1,3:1,
  4:2,5:2,
  6:4,7:4,
  8:8,9:8,
  10:16
};

const safetyLevels = [2,4,6,8,10];

// =========================
// HELPERS
// =========================
function unit(){ return parseFloat(document.getElementById("unitSize").value) || 1; }
function cur(){ return document.getElementById("currency").value; }

function getBetAmount(){
  if(state.level > 10) return 0;

  let base = levelBets[state.level];

  if(state.recoveryMode) base *= 2;

  if(state.sublevel){
    if(safetyLevels.includes(state.level)) return base * unit();
    return base * 2 * unit();
  }

  return base * unit();
}

// =========================
// STRATEGY (UNCHANGED)
// =========================
function getBetSide(){
  if(state.history.length < 6) return null;

  let strat = document.getElementById("strategy").value;

  if(strat === "follow"){
    return state.lastWin || state.history[state.history.length-1];
  }

  if(strat === "predictor"){
    let last6 = state.history.slice(-6);
    let redCount = last6.filter(x => x==="R" || x==="P").length;
    let blackCount = last6.filter(x => x==="B").length;

    if(gameMode==="roulette"){
      return redCount >= blackCount ? "R" : "B";
    }
    return redCount >= blackCount ? "P" : "B";
  }

  if(state.mirrorSet.length === 0){
    let baseSet = state.history.slice(-6);

    if(strat === "mirror"){
      state.mirrorSet = [...baseSet];
    }

    if(strat === "nomirror"){
      state.mirrorSet = baseSet.map(x=>{
        if(gameMode==="roulette"){
          return x==="R" ? "B" : "R";
        }
        return x==="P" ? "B" : "P";
      });
    }

    state.mirrorIndex = 0;
  }

  return state.mirrorSet[state.mirrorIndex % 6];
}

// =========================
// BACCARAT / ROULETTE (UNCHANGED)
// =========================
function result(isWin){
  if(gameMode==="blackjack") return;
  if(state.history.length < 6) return;

  let betSide = getBetSide();
  let amt = getBetAmount();

  let actual;
  if(gameMode==="roulette"){
    actual = isWin ? betSide : (betSide==="R"?"B":"R");
  } else {
    actual = isWin ? betSide : (betSide==="P"?"B":"P");
  }

  state.history.push(actual);
  if(state.history.length > 6) state.history.shift();

  state.lastWin = actual;

  if(state.level===1 && isWin){
    state.bankroll += amt;
    state.roundProfit += amt;
    finishRound("Round Complete","lime");
    return;
  }

  if(state.level===10 && !isWin){
    state.bankroll -= amt;
    state.roundProfit -= amt;
    finishRound("Round Lost - Change Table","red");
    return;
  }

  if(isWin){
    state.bankroll += amt;
    state.roundProfit += amt;
  } else {
    state.bankroll -= amt;
    state.roundProfit -= amt;
  }

  if(safetyLevels.includes(state.level)){
    if(!state.sublevel){
      if(isWin) state.sublevel = true;
      else state.level++;
    } else {
      if(isWin){
        state.roundProfit = unit();
        finishRound("Round Complete","lime");
        return;
      } else {
        state.sublevel = false;
      }
    }
  } else {
    if(!state.sublevel){
      if(isWin) state.sublevel = true;
      else state.level++;
    } else {
      if(isWin){
        state.roundProfit = unit();
        finishRound("Round Complete","lime");
        return;
      } else {
        state.sublevel = false;
        state.level++;
      }
    }
  }

  state.mirrorIndex++;
  renderHistory();
  updateDisplay();
}

// =========================
// 🃏 BLACKJACK (UPDATED)
// =========================
function bjPrepare(type){
  if(type==="split"){
    if(state.bjMultiplier === 2) return alert("Cannot split after a split");
    state.bjMultiplier = 2;
  }

  if(type==="double"){
    if(state.bjMultiplier === 2) return alert("No double after split");
    state.bjMultiplier = 2;
  }

  ["bjWin","bjLose","bjPush"].forEach(id=>{
    document.getElementById(id).classList.remove("hidden");
  });
}

function bjResolve(type, mult){
  let amt = getBetAmount() * mult;

  if(type==="push"){
    resetBJUI();
    updateDisplay();
    return;
  }

  let isBJ = false;

  // ✅ Blackjack 1.5x payout
  if(type==="blackjack"){
    isBJ = true;

    let profit = amt * 1.5;
    state.bankroll += profit;
    state.roundProfit += profit;

    if(state.roundProfit === unit()*0.5 || state.roundProfit === unit()){
      finishRound("Blackjack Win - Round Complete","lime");
      resetBJUI();
      return;
    }

    type = "win";
  }

  if(type==="win"){
    if(!isBJ){
      state.bankroll += amt;
      state.roundProfit += amt;
    }

    const isRecoveryWin = (state.roundProfit === 0 && state.level > 1);

    if((state.bankroll >= unit() || state.bankroll === 0) && !isRecoveryWin){
      finishRound("Round Complete","lime");
      resetBJUI();
      return;
    }
  }

  if(type==="lose"){
    state.bankroll -= amt;
    state.roundProfit -= amt;

    if(state.level===10){
      finishRound("Round Lost - Change Table","red");
      resetBJUI();
      return;
    }

    if(mult > 1){
      state.recoveryMode = true;
    }
  }

  if(safetyLevels.includes(state.level)){
    if(!state.sublevel){
      if(type==="win") state.sublevel = true;
      else state.level++;
    } else {
      if(type==="win"){
        state.roundProfit = unit();
        finishRound("Round Complete","lime");
        resetBJUI();
        return;
      } else {
        state.sublevel = false;
      }
    }
  } else {
    if(!state.sublevel){
      if(type==="win") state.sublevel = true;
      else state.level++;
    } else {
      if(type==="win"){
        state.roundProfit = unit();
        finishRound("Round Complete","lime");
        resetBJUI();
        return;
      } else {
        state.sublevel = false;
        state.level++;
      }
    }
  }

  resetBJUI();
  updateDisplay();
}

function resetBJUI(){
  ["bjWin","bjLose","bjPush"].forEach(id=>{
    document.getElementById(id).classList.add("hidden");
  });
  state.bjMultiplier = 1;
}

// =========================
// HISTORY (UNCHANGED)
// =========================
function setupHistoryButtons(){
  let c = document.getElementById("historyButtons");

  if(gameMode==="roulette"){
    c.innerHTML=`
      <button class="bankerBtn" onclick="addManualResult('R')">Red</button>
      <button class="blackBtn" onclick="addManualResult('B')">Black</button>`;
  } else {
    c.innerHTML=`
      <button class="bankerBtn" onclick="addManualResult('B')">B</button>
      <button class="playerBtn" onclick="addManualResult('P')">P</button>`;
  }
}

function addManualResult(side){
  state.history.push(side);
  if(state.history.length>6) state.history.shift();
  renderHistory();
  updateDisplay();
}

function renderHistory(){
  let d=document.getElementById("historyDisplay");
  d.innerHTML="";

  state.history.forEach(h=>{
    let s=document.createElement("span");

    if(gameMode==="roulette"){
      if(h==="R") s.className="rouletteRed";
      else s.className="rouletteBlack";
    } else {
      s.className = h==="P" ? "player" : "banker";
    }

    s.innerText=h;
    d.appendChild(s);
  });
}

// =========================
// DISPLAY (UNCHANGED)
// =========================
function updateDisplay(){
  let bet = getBetAmount();

  document.getElementById("levelDisplay").innerText = "Level " + state.level;

  if(gameMode==="blackjack"){
    let el = document.getElementById("betDisplay");
    el.innerText = "Next Bet is " + cur() + bet;

    if(state.sublevel) el.classList.add("betAmountSublevel");
    else el.classList.remove("betAmountSublevel");

  } else {
    document.getElementById("betDisplay").innerText = "";
  }

  document.getElementById("bankrollAmount").innerText = state.bankroll;
  document.getElementById("profitDisplay").innerText = "Profit: " + cur() + state.sessionProfit;

  let next = document.getElementById("nextBetDisplay");

  if(gameMode!=="blackjack" && state.history.length>=6){
    let side = getBetSide();

    let label = (gameMode==="roulette")
      ? (side==="R"?"Red":"Black")
      : (side==="P"?"Player":"Banker");

    next.innerText = "Next Bet: " + cur() + bet + " on " + label;

    if(state.sublevel) next.classList.add("betAmountSublevel");
    else next.classList.remove("betAmountSublevel");
  } else {
    next.innerText = "";
  }
}

// =========================
// ROUND / RESET (UNCHANGED)
// =========================
function finishRound(msg,color){
  state.sessionProfit += state.roundProfit;

  showMessage(msg,color);
  setTimeout(clearMessage,1500);

  resetRound();
}

function resetRound(){
  state.level = 1;
  state.sublevel = false;
  state.bankroll = 0;
  state.roundProfit = 0;
  state.history = [];
  state.mirrorSet = [];
  state.mirrorIndex = 0;
  state.lastWin = null;
  state.recoveryMode = false;

  renderHistory();
  updateDisplay();
}

// =========================
// SWITCH / RESET (UNCHANGED)
// =========================
function switchGame(){
  gameMode=document.getElementById("gameMode").value;

  document.getElementById("blackjackUI")
    .classList.toggle("hidden",gameMode!=="blackjack");

  document.getElementById("historySection")
    .classList.toggle("hidden",gameMode==="blackjack");

  document.getElementById("baccaratButtons")
    .classList.toggle("hidden",gameMode==="blackjack");

  document.getElementById("strategyWrapper").style.display =
    gameMode==="blackjack"?"none":"inline-block";

  setupHistoryButtons();
  resetGame();
}

function resetGame(){
  state = {
    level:1, sublevel:false, bankroll:0,
    sessionProfit:0, roundProfit:0,
    history:[], lastWin:null,
    mirrorSet:[], mirrorIndex:0,
    bjMultiplier:1, splitUsed:false,
    recoveryMode:false
  };

  renderHistory();
  setupHistoryButtons();
  updateDisplay();
}

// =========================
// MESSAGE
// =========================
function showMessage(msg,color){
  let m=document.getElementById("message");
  m.innerText=msg;
  m.style.color=color;
}
function clearMessage(){
  document.getElementById("message").innerText="";
}

// INIT
switchGame();
updateDisplay();

// =========================
// INFO MODAL (UNCHANGED)
// =========================
function openInfo(){
  document.getElementById("infoModal").style.display = "flex";
}

function closeInfo(){
  document.getElementById("infoModal").style.display = "none";
}

document.addEventListener("click", function(e){
  let modal = document.getElementById("infoModal");
  if(e.target === modal){
    modal.style.display = "none";
  }
});

window.addEventListener("load", function(){
  document.getElementById("infoModal").style.display = "none";
});