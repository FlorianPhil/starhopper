"use strict";

// Short samples have their own mixer. A pad never touches the music transport.
(() => {
  const board = document.querySelector("#pads");
  const banks = document.querySelector("#banks");
  const picker = document.querySelector("#pack");
  const status = document.querySelector("#pad-status");
  const packStatus = document.querySelector("#pack-status");
  const builtIn = [
    ["Scanner", "Flight", "ops/scan", "scanner"],
    ["Shields", "Flight", "ops/shield", "shields"],
    ["Thruster", "Flight", "ops/boost", "thruster"],
    ["Red alert", "Flight", "ops/alert", "alert"],
    ["Radio signal", "Flight", "ops/signal", "radio"],
    ["Confirmation", "Flight", "ops/confirm", "confirm"],
    ["Comet sighting", "Crew", "voice/v_evt_comet", "comet"],
    ["Cookie asteroid", "Crew", "voice/v_evt_cookies", "cookie"],
  ].map(([name, group, file, icon]) => ({
    name,
    group,
    data: "audio/" + file + ".mp3",
    icon,
  }));
  const groupIcons = {
    Defense: "shields",
    Weapons: "alert",
    Engineering: "thruster",
    Droids: "confirm",
    Flight: "scanner",
    Crew: "cookie",
  };
  const namedIcons = Object.fromEntries(builtIn.map((pad) => [pad.name, pad.icon]));
  const storedKey = new URL("personal-pad-pack", document.baseURI).href;
  const cacheName = "starhopper-personal-pads-v1";
  let charge;
  let pads = [];
  let group = "All";
  let active;
  let hit = 0;
  let revision = 0;

  function trustedIcon(value) {
    if (typeof value !== "string" || value.length > 3 * 1024 * 1024) return false;
    const match = /^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!match || match[1].length % 4 !== 0) return false;
    const padding = match[1].endsWith("==") ? 2 : match[1].endsWith("=") ? 1 : 0;
    return match[1].length / 4 * 3 - padding <= 2 * 1024 * 1024;
  }

  function iconSource(pad) {
    if (trustedIcon(pad.icon)) return pad.icon;
    const key = namedIcons[pad.name] || groupIcons[pad.group] || "scanner";
    return window.tripIcons?.[key] || `img/deck/${key}.webp`;
  }

  function startCharge(button) {
    charge?.cancel();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    charge = button
      .querySelector(".pad-charge")
      .animate(
        [
          { transform: reduced ? "scaleX(1)" : "scaleX(0)" },
          { transform: "scaleX(1)" },
        ],
        { duration: 1000, easing: "linear" },
      );
  }

  function decode(pad) {
    if (!pad.buffer) {
      pad.buffer = (async () => {
        const response = await fetch(pad.data);
        if (!response.ok) throw new Error("Sound unavailable");
        const buffer = await flightMix
          .get()
          .context.decodeAudioData(await response.arrayBuffer());
        pad.duration = buffer.duration;
        const samples = buffer.getChannelData(0);
        pad.peaks = Array.from({ length: 16 }, (_, index) => {
          const first = Math.floor((samples.length * index) / 16);
          const end = Math.floor((samples.length * (index + 1)) / 16);
          let power = 0;
          for (let i = first; i < end; i += 24)
            power += samples[i] * samples[i];
          return Math.sqrt(power / Math.max(1, Math.ceil((end-first)/24)));
        });
        if (pad.preview?.isConnected) paintWave(pad);
        return buffer;
      })().catch((error) => {
        delete pad.buffer;
        throw error;
      });
    }
    return pad.buffer;
  }

  function stopPad() {
    if (!active) return;
    const { source, gain, button } = active;
    button.dataset.playing = "false";
    const now = source.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.004);
    source.stop(now + 0.025);
    active = null;
  }

  async function playPad(pad, button) {
    const ticket = ++hit;
    startCharge(button);
    try {
      const { context: audio, effects } = flightMix.get();
      const [, buffer] = await Promise.all([audio.resume(), decode(pad)]);
      if (ticket !== hit) return;
      stopPad();
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      gain.gain.value = 0.85;
      source.buffer = buffer;
      source.connect(gain).connect(effects);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (active?.source !== source) return;
        status.textContent = "";
        button.dataset.playing = "false";
        active = null;
      };
      active = { source, gain, button };
      source.start();
      button.dataset.playing = "true";
      status.textContent = pad.name;
    } catch {
      if (ticket === hit) {
        charge?.cancel();
        status.textContent = "Could not play " + pad.name + ". Tap to retry.";
      }
    }
  }

  function paintWave(pad) {
    const preview = pad.preview;
    preview.replaceChildren();
    const wave = document.createElement("span");
    wave.className = "waveform";
    const max = Math.max(...pad.peaks, 0.001);
    for (const peak of pad.peaks) {
      const bar = document.createElement("i");
      bar.style.height = Math.round(2 + 11 * Math.sqrt(peak / max)) + "px";
      wave.append(bar);
    }
    const duration = document.createElement("span");
    duration.textContent = pad.duration.toFixed(1) + "s";
    preview.append(wave, duration);
  }

  function draw() {
    banks.replaceChildren();
    for (const name of new Set(["All", ...pads.map((pad) => pad.group)])) {
      const button = document.createElement("button");
      button.textContent = name;
      button.dataset.bank = name;
      button.setAttribute("aria-pressed", name === group);
      button.onclick = () => {
        group = name;
        draw();
      };
      banks.append(button);
    }
    board.replaceChildren();
    for (const pad of pads.filter(
      (pad) => group === "All" || pad.group === group,
    )) {
      const button = document.createElement("button");
      button.setAttribute("aria-label", pad.name);
      button.dataset.bank = pad.group;
      const icon = document.createElement("img");
      icon.className = "pad-icon";
      icon.src = iconSource(pad);
      icon.onerror = () => {
        icon.onerror = null;
        const fallback = namedIcons[pad.name] || groupIcons[pad.group] || "scanner";
        icon.src = window.tripIcons?.[fallback] || `img/deck/${fallback}.webp`;
      };
      icon.alt = "";
      icon.setAttribute("aria-hidden", "true");
      const copy = document.createElement("span");
      copy.className = "pad-copy";
      const label = document.createElement("span");
      label.className = "pad-name";
      label.textContent = pad.name;
      pad.preview = document.createElement("span");
      pad.preview.className = "clip-preview";
      pad.preview.setAttribute("aria-hidden", "true");
      copy.append(label, pad.preview);
      button.append(icon, copy);
      if (pad.peaks) paintWave(pad);
      const meter = document.createElement("span");
      meter.className = "pad-charge";
      meter.setAttribute("aria-hidden", "true");
      button.append(meter);
      button.onpointerdown = (event) => {
        if (event.isPrimary && event.button === 0) playPad(pad, button);
      };
      button.onclick = (event) => {
        if (event.detail === 0) playPad(pad, button);
        else {
          // Some touch browsers grant initial audio activation on release.
          const audio = flightMix.get().context;
          if (audio.state !== "running") void audio.resume().catch(() => {});
        }
      };
      board.append(button);
    }
  }

  function show(collection) {
    ++hit;
    stopPad();
    pads = collection;
    group = "All";
    status.textContent = "";
    draw();
  }

  async function prepare(pack) {
    if (
      pack.version !== 1 ||
      !Array.isArray(pack.pads) ||
      !pack.pads.length ||
      pack.pads.length > 48
    )
      throw new Error("Invalid pack");
    const collection = [];
    let sampleSeconds = 0;
    for (const item of pack.pads) {
      if (
        typeof item?.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 80 ||
        typeof item.group !== "string" ||
        !item.group.trim() ||
        item.group.length > 35 ||
        typeof item.data !== "string" ||
        !item.data.startsWith("data:audio/mpeg;base64,")
      )
        throw new Error("Invalid pad");
      const pad = {
        name: item.name,
        group: item.group,
        data: item.data,
        icon: trustedIcon(item.icon) ? item.icon : undefined,
      };
      const buffer = await decode(pad);
      sampleSeconds += buffer.duration;
      if (buffer.duration > 60 || sampleSeconds > 300)
        throw new Error("Pack exceeds the sample limit");
      collection.push(pad);
    }
    return collection;
  }

  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    const ticket = ++revision;
    picker.disabled = true;
    packStatus.textContent = "Preparing sounds…";
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error("Pack too large");
      const json = await file.text();
      const collection = await prepare(JSON.parse(json));
      if (ticket !== revision) return;
      show(collection);
      try {
        const saved = JSON.stringify({
          version: 1,
          pads: collection.map(({ name, group, data, icon }) => ({ name, group, data, icon })),
        });
        await (await caches.open(cacheName)).put(storedKey, new Response(saved));
        packStatus.textContent =
          collection.length + " sounds saved on this device.";
      } catch {
        packStatus.textContent =
          collection.length + " sounds ready for this visit.";
      }
    } catch {
      packStatus.textContent =
        "Could not open this sound pack. Choose a Starhopper JSON pack.";
    } finally {
      picker.disabled = false;
      picker.value = "";
    }
  };

  async function initialize() {
    if (window.tripPack) {
      show(await prepare(window.tripPack));
      packStatus.textContent = pads.length + " sounds aboard.";
      return;
    }
    show(builtIn);
    try {
      const cached = await (await caches.open(cacheName)).match(storedKey);
      if (cached && !revision) {
        const collection = await prepare(await cached.json());
        if (!revision) show(collection);
        return;
      }
    } catch {
      /* The bundled pads also work when storage is unavailable. */
    }
    await Promise.allSettled(builtIn.map(decode));
  }
  initialize().catch(() => {
    status.textContent =
      "Could not prepare the soundboard. Load a sound pack to retry.";
  });
})();
