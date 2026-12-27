// === SIMULADOR DE DUELOS MILLENNIUM NEXUS (PARTE 1) ===
let duel = null;

function prepararPantallaDuelo() {
  document.getElementById("duelo-setup-screen").style.display = "flex";
  document.getElementById("duelo-board-screen").style.display = "none";
  const decks = Object.values(obtenerDecksAgrupados());
  const selP = document.getElementById("duelo-sel-player");
  const selA = document.getElementById("duelo-sel-ai");

  if (decks.length === 0) {
    selP.innerHTML = '<option value="">(Primero arma 1 Deck en Mis Decks)</option>';
    selA.innerHTML = '<option value="">(Sin Decks)</option>';
  } else {
    const opts = decks.map(d => '<option value="' + d.nombre + '">' + d.nombre + ' (Main:' + d.main.length + ' / Extra:' + d.extra.length + ')</option>').join("");
    selP.innerHTML = opts;
    selA.innerHTML = opts;
    if (decks.length > 1) selA.selectedIndex = 1;
  }
  const act = (appData.reglas || []).filter(r => String(r.Estado || "").toLowerCase() === "activa" || String(r.Estado || "").toLowerCase() === "validada");
  document.getElementById("duelo-reglas-status").innerText = "Reglas IA activas: " + act.length;
}

function barajarArray(arr) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function logDuelo(msg) {
  const box = document.getElementById("duelo-log");
  box.innerHTML += "<div>• " + msg + "</div>";
  box.scrollTop = box.scrollHeight;
}

async function cargarStatsRealesDecks(listaCartas) {
  const baseApi = "https://db." + "https://ygoprodeck.com";
  for (let c of listaCartas) {
    if (c._atkReal !== undefined && c._atkReal > 0) continue;
    const esMon = String(c["Tipo de Carta"] || "").toLowerCase().includes("monstruo");
    if (!esMon) { c._atkReal = 0; c._defReal = 0; continue; }
    if (c.ATK !== undefined && c.ATK !== "") {
      c._atkReal = parseInt(c.ATK) || 0;
      c._defReal = parseInt(c.DEF) || 0;
      continue;
    }
    const nombre = encodeURIComponent(String(c["Nombre de la Carta"] || "").trim());
    let info = null;
    try {
      let res = await fetch(baseApi + "?name=" + nombre);
      if (res.ok) { info = (await res.json()).data?.[0]; }
      if (!info) {
        res = await fetch(baseApi + "?language=es&name=" + nombre);
        if (res.ok) { info = (await res.json()).data?.[0]; }
      }
      if (!info) {
        res = await fetch(baseApi + "?fname=" + nombre);
        if (res.ok) { info = (await res.json()).data?.[0]; }
      }
    } catch (e) {}
    c._atkReal = info && info.atk !== undefined ? info.atk : 0;
    c._defReal = info && info.def !== undefined ? info.def : 0;
  }
}
async function iniciarDueloNexus() {
  const decks = obtenerDecksAgrupados();
  const nomP = document.getElementById("duelo-sel-player").value;
  const nomA = document.getElementById("duelo-sel-ai").value;
  if (!nomP || !nomA || !decks[nomP] || !decks[nomA]) return alert("Selecciona Decks válidos.");

  const btn = event?.target;
  if (btn) { btn.innerText = "⏳ Cargando ATK/DEF..."; btn.disabled = true; }

  await cargarStatsRealesDecks([...decks[nomP].main, ...decks[nomP].extra, ...decks[nomA].main, ...decks[nomA].extra]);
  if (btn) { btn.innerText = "¡INICIAR DUELO!"; btn.disabled = false; }

  const modo = document.getElementById("duelo-sel-turno").value;
  const iniJug = modo === "azar" ? Math.random() < 0.5 : (modo === "jugador");

  duel = {
    turno: 1, activo: iniJug ? "player" : "ai", fase: "DP", normalSummonUsada: false, accionPendiente: null,
    player: { nombre: nomP, lp: 8000, deck: barajarArray(decks[nomP].main), extra: [...decks[nomP].extra], hand: [], mZones: [null,null,null,null,null], stZones: [null,null,null,null,null], field: null, gy: [], banished: [] },
    ai: { nombre: nomA, lp: 8000, deck: barajarArray(decks[nomA].main), extra: [...decks[nomA].extra], hand: [], mZones: [null,null,null,null,null], stZones: [null,null,null,null,null], field: null, gy: [], banished: [] },
    emz: [null, null]
  };

  for (let i = 0; i < 5; i++) {
    if (duel.player.deck.length) duel.player.hand.push(duel.player.deck.shift());
    if (duel.ai.deck.length) duel.ai.hand.push(duel.ai.deck.shift());
  }

  document.getElementById("duelo-setup-screen").style.display = "none";
  document.getElementById("duelo-board-screen").style.display = "flex";
  document.getElementById("duelo-log").innerHTML = "";
  logDuelo("Inicia " + (iniJug ? "TÚ" : "IA Nexus") + " (R003: Turno 1 sin robo ni Battle Phase).");
  actualizarTableroDuelo();
  if (!iniJug) setTimeout(ejecutarTurnoIA, 1000);
}

function cambiarFase(nueva) {
  if (!duel || duel.activo !== "player") return;
  const orden = ["DP", "SP", "MP1", "BP", "MP2", "EP"];
  if (orden.indexOf(nueva) <= orden.indexOf(duel.fase)) return logDuelo("No puedes retroceder fase.");
  if (duel.turno === 1 && nueva === "BP") return logDuelo("Turno 1: sin Battle Phase.");
  if (duel.fase !== "BP" && nueva === "MP2") return logDuelo("Solo entras a MP2 tras Battle Phase.");

  duel.fase = nueva;
  duel.accionPendiente = null;
  logDuelo("Fase: " + nueva);
  if (nueva === "EP") setTimeout(pasarTurnoA_IA, 700);
  actualizarTableroDuelo();
}

function pasarTurnoA_IA() {
  duel.turno++;
  duel.activo = "ai";
  duel.fase = "DP";
  duel.normalSummonUsada = false;
  duel.accionPendiente = null;
  if (duel.ai.deck.length) duel.ai.hand.push(duel.ai.deck.shift());
  logDuelo("Turno " + duel.turno + " (IA Nexus)");
  actualizarTableroDuelo();
  setTimeout(ejecutarTurnoIA, 800);
}

function ejecutarTurnoIA() {
  if (!duel || duel.activo !== "ai") return;
  duel.fase = "MP1";
  const idx = duel.ai.hand.findIndex(c => {
    const mon = String(c["Tipo de Carta"] || "").toLowerCase().includes("monstruo");
    const niv = parseInt(String(c["Nivel / Rango / Link"] || "").replace(/\D/g, "")) || 0;
    return mon && niv > 0 && niv <= 4;
  });
  const zLibre = duel.ai.mZones.findIndex(z => z === null);
  if (idx !== -1 && zLibre !== -1) {
    const carta = duel.ai.hand.splice(idx, 1)[0];
    duel.ai.mZones[zLibre] = { card: carta, pos: "ATK", bocaAbajo: false };
    logDuelo("IA Invoca a " + carta["Nombre de la Carta"] + " en Zona " + (zLibre + 1));
  }
   if (duel.turno > 1) {
    duel.fase = "BP";
    const atkSlot = duel.ai.mZones.find(z => z && z.pos === "ATK" && !z.bocaAbajo);
    const jugDef = duel.player.mZones.some(z => z !== null);
    if (atkSlot && !jugDef) {
      const dmgIA = atkSlot.card._atkReal || 0;
      duel.player.lp = Math.max(0, duel.player.lp - dmgIA);
      logDuelo("IA ataca directo con " + atkSlot.card["Nombre de la Carta"] + " (-" + dmgIA + " LP).");
      if (duel.player.lp <= 0) { actualizarTableroDuelo(); return alert("Ganó IA Nexus."); }
    }
  }
  duel.turno++;
  duel.activo = "player";
  duel.fase = "DP";
  duel.normalSummonUsada = false;
  duel.player.mZones.forEach(s => { if (s) { s.ataco = false; s.cambioPos = false; } });
  if (duel.player.deck.length) duel.player.hand.push(duel.player.deck.shift());
  logDuelo("Turno " + duel.turno + " (TU TURNO): Robas 1 carta.");
  actualizarTableroDuelo();
}
// === MOTOR DE DUELOS: BLOQUE 2 (SACRIFICIOS R020, POSICIÓN R021 Y COMBATE REAL R026) ===
function seleccionarCartaMano(idx) {
  if (!duel || duel.activo !== "player") return;
  if (duel.fase !== "MP1" && duel.fase !== "MP2") return logDuelo("⚠️ Solo en MP1 o MP2.");
  const c = duel.player.hand[idx];
  const esMon = String(c["Tipo de Carta"] || "").toLowerCase().includes("monstruo");

  if (esMon) {
    if (duel.normalSummonUsada) return logDuelo("⚠️ R019: Invocación Normal ya usada este turno.");
    const niv = parseInt(String(c["Nivel / Rango / Link"] || "").replace(/\D/g, "")) || 1;
    const reqSac = niv >= 7 ? 2 : (niv >= 5 ? 1 : 0);
    const monsCampo = duel.player.mZones.map((s, i) => s ? i : -1).filter(i => i !== -1);

    if (reqSac > 0 && monsCampo.length < reqSac) {
      return logDuelo("⚠️ R020: Nivel " + niv + " requiere " + reqSac + " sacrificio(s) en campo.");
    }

    const op = prompt(c["Nombre de la Carta"] + " (Nv." + niv + " | ATK " + (c._atkReal || 0) + " / DEF " + (c._defReal || 0) + ")\n1 = Invocar Ataque\n2 = Colocar Defensa");
    if (op !== "1" && op !== "2") return;

    duel.accionPendiente = {
      tipo: op === "1" ? "summon" : "set_m",
      cardIdx: idx,
      pos: op === "1" ? "ATK" : "DEF",
      bocaAbajo: op === "2",
      sacrificiosFaltantes: reqSac
    };

    if (reqSac > 0) {
      logDuelo("🔥 R020: Toca " + reqSac + " monstruo(s) tuyo(s) en campo para Sacrificar.");
    } else {
      logDuelo("👉 Elige una casilla libre (1-5).");
    }
  } else {
    const op = prompt(c["Nombre de la Carta"] + "\n1 = Activar boca arriba\n2 = Colocar boca abajo");
    if (op === "1" || op === "2") {
      duel.accionPendiente = { tipo: "st", cardIdx: idx, bocaAbajo: op === "2" };
      logDuelo("👉 Elige una Zona M/T libre (1-5).");
    }
  }
  actualizarTableroDuelo();
}

function clickZonaJugador(tipo, i) {
  if (!duel || duel.activo !== "player") return;
  const p = duel.accionPendiente;

  // Paso A: Si está pagando sacrificios (R020)
  if (p && p.sacrificiosFaltantes > 0) {
    if (tipo !== "M" || !duel.player.mZones[i]) return logDuelo("⚠️ Toca uno de tus monstruos en campo para sacrificar.");
    const sac = duel.player.mZones[i];
    duel.player.gy.push(sac.card);
    duel.player.mZones[i] = null;
    p.sacrificiosFaltantes--;
    logDuelo("🔥 Sacrificas a " + sac.card["Nombre de la Carta"] + ".");
    if (p.sacrificiosFaltantes === 0) logDuelo("👉 Ahora elige una casilla libre (1-5) para invocar.");
    return actualizarTableroDuelo();
  }

  // Paso B: Colocar monstruo en casilla libre
  if (p && tipo === "M" && (p.tipo === "summon" || p.tipo === "set_m")) {
    if (duel.player.mZones[i]) return logDuelo("⚠️ Casilla ocupada.");
    const c = duel.player.hand.splice(p.cardIdx, 1)[0];
    duel.player.mZones[i] = { card: c, pos: p.pos, bocaAbajo: p.bocaAbajo, turnoInvocado: duel.turno, cambioPos: false, ataco: false };
    duel.normalSummonUsada = true;
    duel.accionPendiente = null;
    logDuelo("✅ " + (p.bocaAbajo ? "Colocas" : "Invocas") + " a " + c["Nombre de la Carta"] + " en Zona " + (i + 1) + ".");
    return actualizarTableroDuelo();
  }

  // Paso C: Colocar Mágica/Trampa
  if (p && tipo === "ST" && p.tipo === "st") {
    if (duel.player.stZones[i]) return logDuelo("⚠️ Zona M/T ocupada.");
    const c = duel.player.hand.splice(p.cardIdx, 1)[0];
    duel.player.stZones[i] = { card: c, bocaAbajo: p.bocaAbajo, turnoColocada: duel.turno };
    duel.accionPendiente = null;
    logDuelo("✅ M/T en Zona " + (i + 1) + ": " + c["Nombre de la Carta"]);
    return actualizarTableroDuelo();
  }

  // Paso D: Interactuar con monstruo propio ya en campo
  if (tipo === "M" && duel.player.mZones[i]) {
    const s = duel.player.mZones[i];
    if (duel.fase === "MP1" || duel.fase === "MP2") {
      const op = prompt(s.card["Nombre de la Carta"] + " (ATK " + (s.card._atkReal || 0) + " / DEF " + (s.card._defReal || 0) + ")\n1 = Ver carta\n2 = Cambiar posición (ATK ↔ DEF)");
      if (op === "2") {
        if (s.turnoInvocado === duel.turno || s.cambioPos || s.ataco) {
          return logDuelo("⚠️ R021: No puede cambiar de posición este turno.");
        }
        s.pos = s.pos === "ATK" ? "DEF" : "ATK";
        s.bocaAbajo = false;
        s.cambioPos = true;
        logDuelo("🔄 " + s.card["Nombre de la Carta"] + " pasa a " + s.pos + ".");
        actualizarTableroDuelo();
      } else if (op === "1") {
        abrirModal(s.card, false);
      }
    } else if (duel.fase === "BP") {
      if (s.pos !== "ATK" || s.bocaAbajo) return logDuelo("⚠️ Solo monstruos en Ataque boca arriba pueden atacar.");
      if (s.ataco) return logDuelo("⚠️ Este monstruo ya atacó este turno.");
      resolverCombateJugador(i);
    } else {
      abrirModal(s.card, false);
    }
  }
}

function resolverCombateJugador(idxAtk) {
  const atkSlot = duel.player.mZones[idxAtk];
  const atkVal = atkSlot.card._atkReal || 0;
  const objetivos = duel.ai.mZones.map((s, i) => s ? i : -1).filter(i => i !== -1);

  if (objetivos.length === 0) {
    atkSlot.ataco = true;
    duel.ai.lp = Math.max(0, duel.ai.lp - atkVal);
    logDuelo("⚔️ Ataque directo con " + atkSlot.card["Nombre de la Carta"] + " (-" + atkVal + " LP).");
    actualizarTableroDuelo();
    if (duel.ai.lp <= 0) alert("🎉 ¡Ganaste el duelo!");
    return;
  }

  let idxObj = objetivos[0];
  if (objetivos.length > 1) {
    const lista = objetivos.map(i => (i + 1) + " = " + (duel.ai.mZones[i].bocaAbajo ? "Monstruo Boca Abajo" : duel.ai.mZones[i].card["Nombre de la Carta"])).join("\n");
    const sel = parseInt(prompt("Elige objetivo de ataque (Zona):\n" + lista)) - 1;
    if (!objetivos.includes(sel)) return logDuelo("⚠️ Objetivo inválido.");
    idxObj = sel;
  }

  const defSlot = duel.ai.mZones[idxObj];
  defSlot.bocaAbajo = false;
  atkSlot.ataco = true;
  const defAtk = defSlot.card._atkReal || 0;
  const defDef = defSlot.card._defReal || 0;

  if (defSlot.pos === "ATK") {
    if (atkVal > defAtk) {
      const diff = atkVal - defAtk;
      duel.ai.lp = Math.max(0, duel.ai.lp - diff);
      duel.ai.gy.push(defSlot.card);
      duel.ai.mZones[idxObj] = null;
      logDuelo("⚔️ R026: " + atkSlot.card["Nombre de la Carta"] + " (" + atkVal + ") destruye a " + defSlot.card["Nombre de la Carta"] + " (" + defAtk + ") [-" + diff + " LP IA].");
    } else if (atkVal < defAtk) {
      const diff = defAtk - atkVal;
      duel.player.lp = Math.max(0, duel.player.lp - diff);
      duel.player.gy.push(atkSlot.card);
      duel.player.mZones[idxAtk] = null;
      logDuelo("💥 R026: Tu monstruo (" + atkVal + ") es destruido por " + defSlot.card["Nombre de la Carta"] + " (" + defAtk + ") [-" + diff + " LP TÚ].");
    } else {
      duel.ai.gy.push(defSlot.card); duel.ai.mZones[idxObj] = null;
      duel.player.gy.push(atkSlot.card); duel.player.mZones[idxAtk] = null;
      logDuelo("💥 R026: Empate (" + atkVal + " ATK), ambos monstruos son destruidos.");
    }
  } else {
    if (atkVal > defDef) {
      duel.ai.gy.push(defSlot.card);
      duel.ai.mZones[idxObj] = null;
      logDuelo("⚔️ R026: " + atkSlot.card["Nombre de la Carta"] + " (" + atkVal + ") destruye en Defensa a " + defSlot.card["Nombre de la Carta"] + " (" + defDef + " DEF).");
    } else if (atkVal < defDef) {
      const diff = defDef - atkVal;
      duel.player.lp = Math.max(0, duel.player.lp - diff);
      logDuelo("🛡️ R026: DEF mayor (" + defDef + " > " + atkVal + "). Recibes -" + diff + " LP de daño.");
    } else {
      logDuelo("🛡️ R026: ATK igual a DEF (" + atkVal + "). Ninguno es destruido.");
    }
  }

  actualizarTableroDuelo();
  if (duel.ai.lp <= 0) alert("🎉 ¡Ganaste el duelo!");
  if (duel.player.lp <= 0) alert("💀 ¡Tus LP llegaron a 0! Ganó IA Nexus.");
}
function verificarExtraDeckDisponible() {
  if (!duel || duel.player.extra.length === 0) return false;
  const libre = duel.player.mZones.some(z => z === null) || duel.emz.some(z => z === null);
  const mons = duel.player.mZones.filter(z => z !== null).length;
  const poli = duel.player.hand.some(c => String(c["Nombre de la Carta"] || "").toLowerCase().includes("fusion"));
  return libre && (poli || mons >= 2);
}

function abrirExtraDeckJugador() {
  if (!duel) return;
  const txt = duel.player.extra.map((c, i) => (i + 1) + ". " + c["Nombre de la Carta"]).join("\n");
  alert("EXTRA DECK:\n" + (txt || "Vacío"));
}

function verCementerio(quien) {
  if (!duel) return;
  const txt = duel[quien].gy.map((c, i) => (i + 1) + ". " + c["Nombre de la Carta"]).join("\n");
  alert("CEMENTERIO:\n" + (txt || "Vacío"));
}

function terminarDueloManual() {
  if (confirm("¿Abandonar duelo?")) { duel = null; prepararPantallaDuelo(); }
}

function actualizarTableroDuelo() {
  if (!duel) return;
  document.getElementById("duelo-lp-ai").innerText = duel.ai.lp;
  document.getElementById("duelo-lp-player").innerText = duel.player.lp;
  document.getElementById("duelo-hand-ai-count").innerText = duel.ai.hand.length;
  document.getElementById("duelo-turn-num").innerText = duel.turno;
  document.getElementById("duelo-turn-owner").innerText = duel.activo === "player" ? "TU TURNO" : "TURNO IA";

  document.getElementById("ai-deck-cnt").innerText = duel.ai.deck.length;
  document.getElementById("ai-ed-cnt").innerText = duel.ai.extra.length;
  document.getElementById("ai-gy-cnt").innerText = duel.ai.gy.length;
  document.getElementById("ai-ban-cnt").innerText = duel.ai.banished.length;

  document.getElementById("pl-deck-cnt").innerText = duel.player.deck.length;
  document.getElementById("pl-ed-cnt").innerText = duel.player.extra.length;
  document.getElementById("pl-gy-cnt").innerText = duel.player.gy.length;
  document.getElementById("pl-ban-cnt").innerText = duel.player.banished.length;

  document.getElementById("ed-ready-dot").style.display = verificarExtraDeckDisponible() ? "inline" : "none";
  ["DP", "SP", "MP1", "BP", "MP2", "EP"].forEach(f => {
    const b = document.getElementById("fase-" + f);
    if (b) b.classList.toggle("active", duel.fase === f);
  });

  const p = duel.accionPendiente;
  document.getElementById("player-m-zones").innerHTML = duel.player.mZones.map((s, i) => {
    const hl = (p && (p.tipo === "summon" || p.tipo === "set_m") && !s) ? "highlight" : "";
    if (!s) return '<div class="duel-slot ' + hl + '" onclick="clickZonaJugador(\'M\',' + i + ')">M' + (i + 1) + '</div>';
    const img = s.bocaAbajo ? "carta_dorso_v2.jpg" : (s.card.Imagen || "carta_dorso_v2.jpg");
    return '<div class="duel-slot ' + (s.pos === "DEF" ? "def" : "") + '" onclick="clickZonaJugador(\'M\',' + i + ')"><img src="' + img + '" /></div>';
  }).join("");

  document.getElementById("player-st-zones").innerHTML = duel.player.stZones.map((s, i) => {
    const hl = (p && p.tipo === "st" && !s) ? "highlight" : "";
    if (!s) return '<div class="duel-slot ' + hl + '" onclick="clickZonaJugador(\'ST\',' + i + ')">M/T' + (i + 1) + '</div>';
    const img = s.bocaAbajo ? "carta_dorso_v2.jpg" : (s.card.Imagen || "carta_dorso_v2.jpg");
    return '<div class="duel-slot" onclick="clickZonaJugador(\'ST\',' + i + ')"><img src="' + img + '" /></div>';
  }).join("");

  document.getElementById("ai-m-zones").innerHTML = [...duel.ai.mZones].reverse().map((s, i) => {
    if (!s) return '<div class="duel-slot">M' + (5 - i) + '</div>';
    const img = s.bocaAbajo ? "carta_dorso_v2.jpg" : (s.card.Imagen || "carta_dorso_v2.jpg");
    return '<div class="duel-slot ' + (s.pos === "DEF" ? "def" : "") + '"><img src="' + img + '" /></div>';
  }).join("");

  document.getElementById("ai-st-zones").innerHTML = [...duel.ai.stZones].reverse().map((s, i) => {
    if (!s) return '<div class="duel-slot">M/T' + (5 - i) + '</div>';
    const img = s.bocaAbajo ? "carta_dorso_v2.jpg" : (s.card.Imagen || "carta_dorso_v2.jpg");
    return '<div class="duel-slot"><img src="' + img + '" /></div>';
  }).join("");

  document.getElementById("player-hand-bar").innerHTML = duel.player.hand.map((c, idx) =>
    '<div onclick="seleccionarCartaMano(' + idx + ')" style="flex-shrink:0;width:56px;height:80px;border-radius:6px;overflow:hidden;border:1px solid #ffd700;cursor:pointer;"><img src="' + (c.Imagen || "carta_dorso_v2.jpg") + '" style="width:100%;height:100%;object-fit:cover;" /></div>'
  ).join("");
}

async function abrirModalEnsenarRegla() {
  const carta = prompt("Carta o mecánica:");
  if (!carta) return;
  const nombre = prompt("Nombre de la regla:");
  if (!nombre) return;
  const cond = prompt("Condición de activación:");
  if (!cond) return;
  const acc = prompt("Acción obligatoria del motor:");
  if (!acc) return;

  const num = (appData.reglas?.length || 0) + 1;
  const regla = {
    "ID_Regla": "R" + String(num).padStart(3, "0"),
    "Version": "v1.0",
    "Categoria": "Aprendizaje IA",
    "Nombre_Regla": nombre,
    "Condicion_Activacion": cond,
    "Accion_Obligatoria_Motor": acc,
    "Carta_Ejemplo": carta,
    "Estado": "Activa"
  };

  logDuelo("Guardando " + regla.ID_Regla + "...");
  try {
    await fetch(API_URL, { method: "POST", body: JSON.stringify({ action: "add", sheet: "IA_Reglas_Cartas", data: regla }) });
    appData.reglas.push(regla);
    logDuelo("✅ Regla " + regla.ID_Regla + " guardada.");
  } catch (e) { logDuelo("❌ Error al guardar."); }
}
