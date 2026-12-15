(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const screens = ["welcome","game-screen","game-win","rakhi-screen","balloons-screen","balloons-win","letter-screen","invitation-screen","final-screen"];
  const progressLabels = ["A little beginning","A playful little quest","A perfect little moment","A Rakhi moment","A sky full of sister-love","A little celebration","Words from the heart","One sweet invitation","A memory to keep"];
  let currentScreen = 0, soundOn = false, audioCtx = null;
  const COLORS = ["#f3a8c6","#b9a8e5","#f5bd9c","#91cbb6","#9fc9e8","#e5a2b8"];
  const TYPES = ["flower","star","heart","diamond","bow","sweet"];
  const LETTERS = ["M","A","N","S","I"];
  const LETTER_COLORS = ["#e78db4","#b09be1","#eaa28d","#85c5aa","#8db9dd"];
  let board = [], selected = null, moves = 45, score = 0;
let gameBusy = false, gameWon = false;
let swipeStart = null, ignoreTapUntil = 0;
  let popped = new Set(), letterTimer = null, letterIndex = 0, letterOpened = false;

  function showScreen(index) {
    currentScreen = index;
    screens.forEach((id,i) => $(id).classList.toggle("active", i === index));
    $("journey-label").textContent = progressLabels[index];
    $("journey-progress").style.width = `${(index/(screens.length-1))*100}%`;
    window.scrollTo({top:0,behavior:"smooth"});
  }
  function sound(freq=520,duration=.09,type="sine") {
    if(!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc=audioCtx.createOscillator(), gain=audioCtx.createGain();
      osc.type=type; osc.frequency.value=freq; gain.gain.setValueAtTime(.045,audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);
      osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+duration);
    } catch(e) { /* Audio is optional; gameplay remains available. */ }
  }
  $("sound-toggle").addEventListener("click",()=>{
    soundOn=!soundOn;$("sound-toggle").setAttribute("aria-pressed",String(soundOn));
    $("sound-toggle").querySelector("span").textContent=soundOn?"Sound on":"Sound off";
    if(soundOn)sound(660,.12);
  });
  function confetti(count=95) {
    const layer=$("confetti-layer");const colors=["#e99cbe","#b8a5df","#f5c49e","#a4d7c3","#f3d98c","#a7cce8"];
    for(let i=0;i<count;i++){
      const piece=document.createElement("i");piece.className="confetti-piece";
      piece.style.left=Math.random()*100+"%";piece.style.background=colors[i%colors.length];
      piece.style.animationDelay=(Math.random()*.9)+"s";piece.style.animationDuration=(2.5+Math.random()*2)+"s";
      piece.style.transform=`rotate(${Math.random()*360}deg)`;layer.appendChild(piece);
      setTimeout(()=>piece.remove(),5000);
    }
  }
  function enter(){showScreen(1);initGame();}
  $("enter-btn").addEventListener("click",enter);
  $("to-rakhi").addEventListener("click",()=>showScreen(3));
  $("to-balloons").addEventListener("click",()=>showScreen(4));
  $("to-letter").addEventListener("click",()=>showScreen(6));
  $("open-letter").addEventListener("click",()=>showScreen(6));
  $("to-invitation").addEventListener("click",()=>showScreen(7));

  // Candy board: ordinary pieces match and fall; letter candies are persistent tokens.
  const randType=()=>TYPES[Math.floor(Math.random()*TYPES.length)];
  function makeOrdinary(){return {kind:"ordinary",type:randType()};}
  function makeLetter(letter){return {kind:"letter",type:letter};}
  function matchesAt(r,c,b=board){
    const cell=b[r]?.[c];if(!cell||cell.kind!=="ordinary")return [];
    const horizontal=[[r,c]],vertical=[[r,c]];
    for(let x=c-1;x>=0&&b[r][x]?.kind==="ordinary"&&b[r][x].type===cell.type;x--)horizontal.unshift([r,x]);
    for(let x=c+1;x<7&&b[r][x]?.kind==="ordinary"&&b[r][x].type===cell.type;x++)horizontal.push([r,x]);
    for(let y=r-1;y>=0&&b[y][c]?.kind==="ordinary"&&b[y][c].type===cell.type;y--)vertical.unshift([y,c]);
    for(let y=r+1;y<7&&b[y][c]?.kind==="ordinary"&&b[y][c].type===cell.type;y++)vertical.push([y,c]);
    return [...(horizontal.length>=3?horizontal:[]),...(vertical.length>=3?vertical:[])];
  }
  function allMatches(b=board){
    const set=new Set();
    for(let r=0;r<7;r++)for(let c=0;c<7;c++)matchesAt(r,c,b).forEach(([y,x])=>set.add(`${y},${x}`));
    return [...set].map(s=>s.split(",").map(Number));
  }
  function hasInitialMatch(b){return allMatches(b).length>0;}
  function initGame(){
    moves=45;
    score=0;
    selected=null;
    gameBusy=false;
    gameWon=false;
    board=[];
    updateScore();
    // Seed the five letters in a solvable, movable arrangement; ordinary matches create space.
    const seeded=[makeLetter("M"),makeLetter("A"),makeLetter("N"),makeLetter("S"),makeLetter("I")];
    for(let r=0;r<7;r++){board[r]=[];for(let c=0;c<7;c++)board[r][c]=makeOrdinary();}
    // Put the letters in row 3 with gaps so the player must use swaps to line them up.
    [[3,0],[3,2],[3,4],[3,5],[3,6]].forEach(([r,c],i)=>board[r][c]=seeded[i]);
    // Ensure a few immediately matchable patterns without involving letters.
    board[0][0]=makeOrdinary();board[0][1]={...board[0][0]};board[0][2]={...board[0][0]};
    board[6][1]=makeOrdinary();board[6][2]={...board[6][1]};board[6][3]={...board[6][1]};
    renderBoard();updateMoves();updateLetterProgress();$("game-status").textContent="Swap neighbouring sweets. Match 3 to clear them!";
  }
  function renderBoard(){
    const el=$("game-board");el.innerHTML="";
    for(let r=0;r<7;r++)for(let c=0;c<7;c++){
      const cell=board[r][c],btn=document.createElement("button");btn.type="button";
      btn.className="candy"+(cell.kind==="letter"?" letter":"")+(selected&&selected[0]===r&&selected[1]===c?" selected":"");
      btn.dataset.r=r;btn.dataset.c=c;btn.setAttribute("role","gridcell");
      if(cell.kind==="letter"){btn.textContent=cell.type;btn.style.background=LETTER_COLORS[LETTERS.indexOf(cell.type)];btn.setAttribute("aria-label",`Letter ${cell.type}`);}
      else {const idx=TYPES.indexOf(cell.type);btn.textContent=["✿","✦","♥","◆","🎀","●"][idx];btn.style.background=COLORS[idx];btn.setAttribute("aria-label",`${cell.type} candy`);}
     btn.addEventListener("click",()=>{
    if(Date.now() < ignoreTapUntil) return;
    tapCell(r,c);
});
el.appendChild(btn);
    }
  }
  function adjacent(a,b){return Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])===1;}
  
// =====================================
// MOBILE AND DESKTOP SWIPE CONTROLS
// =====================================

const gameBoard = $("game-board");

gameBoard.addEventListener("pointerdown", (event) => {
    const candy = event.target.closest(".candy");

    if (!candy || gameBusy || gameWon) return;

    swipeStart = {
        row: Number(candy.dataset.r),
        col: Number(candy.dataset.c),
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId
    };
});

document.addEventListener("pointerup", async (event) => {
    if (!swipeStart) return;

    if (event.pointerId !== swipeStart.pointerId) return;

    const start = swipeStart;
    swipeStart = null;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    const threshold = 20;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) {
        return;
    }

    // Prevent the swipe from also triggering a normal click.
    ignoreTapUntil = Date.now() + 700;

    if (gameBusy || gameWon) return;

    let targetRow = start.row;
    let targetCol = start.col;

    // Determine the dominant swipe direction.
    if (Math.abs(dx) > Math.abs(dy)) {
        targetCol += dx > 0 ? 1 : -1;
    } else {
        targetRow += dy > 0 ? 1 : -1;
    }

    // Check that the destination is inside the 7x7 board.
    if (
        targetRow < 0 ||
        targetRow >= 7 ||
        targetCol < 0 ||
        targetCol >= 7
    ) {
        return;
    }

    selected = null;

    await swapCells(
        [start.row, start.col],
        [targetRow, targetCol],
        true
    );
});

document.addEventListener("pointercancel", () => {
    swipeStart = null;
});

  // Swipe controls
const gameBoard = $("game-board");

gameBoard.addEventListener("pointerdown", (event) => {
    const candy = event.target.closest(".candy");
    if (!candy || gameBusy || gameWon) return;

    swipeStart = {
        row: Number(candy.dataset.r),
        col: Number(candy.dataset.c),
        x: event.clientX,
        y: event.clientY
    };
});

gameBoard.addEventListener("pointerup", async (event) => {
    if (!swipeStart) return;

    const start = swipeStart;
    swipeStart = null;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    if (Math.hypot(dx, dy) < 18) return;

    const destination = document.elementFromPoint(
        event.clientX, event.clientY
    )?.closest(".candy");

    if (!destination) return;

    const row = Number(destination.dataset.r);
    const col = Number(destination.dataset.c);

    if (Math.abs(start.row-row) + Math.abs(start.col-col) !== 1) return;

    ignoreTapUntil = Date.now() + 700;
    selected = null;

    await swapCells(
        [start.row, start.col],
        [row, col],
        true
    );
});

gameBoard.addEventListener("pointercancel", () => {
    swipeStart = null;
});
  async function tapCell(r,c){
    if(gameBusy||gameWon)return;
    if(!selected){selected=[r,c];renderBoard();return;}
    if(selected[0]===r&&selected[1]===c){selected=null;renderBoard();return;}
    if(!adjacent(selected,[r,c])){selected=[r,c];renderBoard();return;}
    const a=selected;selected=null;await swapCells(a,[r,c],true);
  }
  function swapRaw(a,b){const t=board[a[0]][a[1]];board[a[0]][a[1]]=board[b[0]][b[1]];board[b[0]][b[1]]=t;}
  async function swapCells(a,b,consume){
    if(gameBusy)return;gameBusy=true;swapRaw(a,b);
    const matched=allMatches();
    // Letter tokens can be moved with swaps; ordinary swaps need to produce a match.
    if(!matched.length && board[a[0]][a[1]].kind==="ordinary" && board[b[0]][b[1]].kind==="ordinary"){
      swapRaw(a,b);gameBusy=false;renderBoard();$("game-status").textContent="That swap didn't make a match — try another neighbour.";return;
    }
    if(consume){moves--;updateMoves();}
    sound(480,.08);renderBoard();
    if(matched.length)await clearMatches(matched);
    await resolveBoard();
    renderBoard();updateLetterProgress();checkWin();
    if(!gameWon && moves<=0){$("game-status").textContent="A fresh little try? Shuffle the board to keep playing.";moves=12;updateMoves();}
    gameBusy=false;
  }
  function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
  async function clearMatches(cells){
    const ordinary=cells.filter(([r,c])=>board[r][c]?.kind==="ordinary");
    score += ordinary.length * 10;
updateScore();
    ordinary.forEach(([r,c])=>{const btn=document.querySelector(`.candy[data-r="${r}"][data-c="${c}"]`);if(btn)btn.classList.add("matched");});
    sound(720,.13,"triangle");await sleep(230);
    ordinary.forEach(([r,c])=>board[r][c]=null);
  }
  async function resolveBoard(){
    for(let c=0;c<7;c++){
      const remaining=[];for(let r=6;r>=0;r--)if(board[r][c])remaining.push(board[r][c]);
      for(let r=6;r>=0;r--)board[r][c]=remaining[6-r]||makeOrdinary();
    }
    renderBoard();await sleep(120);
    let guard=0,found=allMatches();
    while(found.length&&guard++<8){await clearMatches(found);for(let c=0;c<7;c++){const remaining=[];for(let r=6;r>=0;r--)if(board[r][c])remaining.push(board[r][c]);for(let r=6;r>=0;r--)board[r][c]=remaining[6-r]||makeOrdinary();}found=allMatches();}
  }
  function updateMoves(){$("moves").textContent=moves;}
  function updateScore(){
    $("score").textContent=score.toLocaleString();
}
  function letterRun(){
    let best=0;
    for(let r=0;r<7;r++)for(let c=0;c<=2;c++){
      let count=0;for(let k=0;k<5;k++)if(board[r][c+k]?.kind==="letter"&&board[r][c+k].type===LETTERS[k])count++;
      best=Math.max(best,count);
    }
    return best;
  }
  function exactWin(){for(let r=0;r<7;r++)for(let c=0;c<=2;c++)if(LETTERS.every((l,k)=>board[r][c+k]?.kind==="letter"&&board[r][c+k].type===l))return true;return false;}
  function updateLetterProgress(){const n=letterRun();$("letter-progress").textContent=`${n} / 5`; $("letter-progress-bar").style.width=(n*20)+"%";}
  function checkWin(){if(exactWin()){gameWon=true;confetti(150);setTimeout(()=>{showScreen(2);confetti(90);},500);}}
  $("shuffle-btn").addEventListener("click",()=>{
    if(gameBusy||gameWon)return;
    // A gentle reshuffle keeps all letter tokens and creates fresh playable ordinary matches.
    const letters=board.flat().filter(x=>x.kind==="letter");
    const slots=[[3,0],[3,2],[3,4],[3,5],[3,6]];
    board=Array.from({length:7},()=>Array.from({length:7},makeOrdinary));
    slots.forEach(([r,c],i)=>board[r][c]=letters.find(x=>x.type===LETTERS[i]));
    board[0][0]=makeOrdinary();board[0][1]={...board[0][0]};board[0][2]={...board[0][0]};
    moves=Math.max(moves,12);selected=null;renderBoard();updateMoves();$("game-status").textContent="Fresh sweets! Keep matching and guide the letters together.";
  });

  const balloonMessages=[
    ["M — Mesmerising","Makes ordinary days brighter just by being her cheerful self."],
    ["A — Adorably Precious","Has a way of turning even the smallest moments into fun."],
    ["N — Nurturing","Has a caring heart and always remembers the people around her."],
    ["S — Sweetest Soul","A perfect mix of mischief, laughter and kindness."],
    ["I — Incredibly Special","Is one of a kind, and I am lucky to have her as my sister. ❤️"],
    ["♥ — Always in your corner","Your brother-by-bond will always be cheering you on. ❤️"]
  ];
  document.querySelectorAll(".balloon").forEach(btn=>btn.addEventListener("click",()=>{
    const id=Number(btn.dataset.balloon);if(popped.has(id))return;popped.add(id);btn.classList.add("popped");sound(800,.15,"triangle");
    const [heading,body]=balloonMessages[id];$("balloon-message").innerHTML=`<strong>${heading}</strong><p>${body}</p>`;
    $("balloon-count").textContent=`${popped.size} of 6 little surprises found`;
    if(popped.size===6){setTimeout(()=>{showScreen(5);confetti(130);},650);$("to-letter").disabled=false;}
  }));

  const letterText=`Dear Mansi,

I honestly don't think words will ever be enough to explain how precious you are to me and how much I appreciate having a person like you in my life. Some people come into our lives and, without even realising it, become such an important part of our little world. You are one of those people.

You know what I find most special about you? Every time something was troubling me, you somehow understood that something wasn't right, even when I hadn't said a single word about it. You listened to my endless rants without making me feel that I was overthinking, without dismissing my feelings or making me regret opening up. You stood by me whenever I needed you, and whenever I called, you made the effort to be there without coming up with excuses. I hope you realise how much these little things mean. They might have seemed ordinary to you, but they meant more to me than you could ever imagine.

And beyond everything you have done for me, I genuinely admire the person you are. Your kindness, your sweetness, your playful little nature and the warmth with which you treat people are things I absolutely adore. I love how you stand up for what you believe is right, how you care for people and how you carry such a beautiful heart. Never let the world take away that softness from you. Stay just as kind, just as cheerful and just as beautifully yourself.

Please take good care of yourself, Mansi. Look after your health, your studies, your parents and your entire family. Never neglect yourself while looking after everyone else. Study well, work hard and become the doctor you dream of becoming. I will always wish to see you become an exceptionally good doctor, but even more than that, I wish to see you become an equally wonderful human being. Because degrees and achievements will tell the world what you have accomplished, but your kindness will tell the world who you truly are.

And there is one thing I really want you to remember. No matter how life unfolds, where our paths take us, or even whether we continue talking regularly in the years ahead, please know that you will always have someone standing in your corner. You will never have to think twice before reaching out to me. Whether it is a difficult day, a little achievement you want to share, something you want to rant about or simply a day when you need someone to listen, I will always be just a call away.

I don't know what the future holds for either of us, but I sincerely hope life treats you with the same kindness that you so effortlessly give to others. May you always find reasons to smile, may your dreams find their way to reality, and may you never have to question how loved, valued and special you are.

Thank you for being Mansi. Thank you for all the little things, the countless conversations, the patience, the laughter and, most importantly, for being the person you are.

Stay happy, stay healthy, keep smiling and never stop being this beautiful soul. You deserve so much goodness in life.

With lots of love,

Geetak ❤️`;
  $("envelope-button").addEventListener("click",()=>{
    if(letterOpened)return;letterOpened=true;$("envelope-button").classList.add("opened");$("envelope-hint").textContent="A little note, from the heart";
    setTimeout(()=>{$("letter-paper").classList.remove("hidden");typeLetter();},650);
  });
  function typeLetter(){
    const el=$("letter-content");el.textContent="";letterIndex=0;
    const tick=()=>{
      if(letterIndex>=letterText.length){$("to-invitation").classList.remove("hidden");return;}
      el.textContent+=letterText[letterIndex++];
      const ch=letterText[letterIndex-1];letterTimer=setTimeout(tick,ch==="\n"?95:ch==="."||ch==="?"?30:12);
    };tick();
  }
  $("yes-choice").addEventListener("click",()=>showChoice("I was secretly hoping you'd say yes! Because a little trip down memory lane is always better when it's with you. 🥹❤️","YES, LET'S GO! 🌸"));
  $("umm-choice").addEventListener("click",()=>showChoice("Umm is just yes taking the scenic route! No pressure, Mansi. I'll bring the sibling jokes, the sweetest memories and maybe a tiny bit of nostalgia. 🥹💗","Okayyy, YES! 💗"));
  function showChoice(message,label){$("choice-row").classList.add("hidden");$("response-text").textContent=message;$("continue-yes").textContent=label;$("choice-response").classList.remove("hidden");confetti(35);}
  $("continue-yes").addEventListener("click",()=>{showScreen(8);confetti(180);sound(880,.25,"triangle");});
  $("restart-btn").addEventListener("click",()=>{
    if(letterTimer)clearTimeout(letterTimer);
    popped=new Set();letterOpened=false;letterIndex=0;letterTimer=null;
    document.querySelectorAll(".balloon").forEach(b=>b.classList.remove("popped"));
    $("balloon-message").innerHTML='<span class="message-sparkle">✧</span><p>Choose a balloon and let a little love float your way.</p>';
    $("balloon-count").textContent="0 of 6 little surprises found";$("to-letter").disabled=true;
    $("envelope-button").classList.remove("opened");$("envelope-hint").textContent="Tap to open your little letter";
    $("letter-paper").classList.add("hidden");$("letter-content").textContent="";$("to-invitation").classList.add("hidden");
    $("choice-row").classList.remove("hidden");$("choice-response").classList.add("hidden");
    document.querySelectorAll(".confetti-piece").forEach(p=>p.remove());
    initGame();showScreen(0);
  });
  showScreen(0);
})();
