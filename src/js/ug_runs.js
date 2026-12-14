// Universal Gold: run slots for the box, so a player can keep several runs at once.
// The calc keeps the live box in localStorage "customsets" (+ "lasttimetrainer"). This file stores a copy of
// each run under "ugRuns" and swaps them in when the player changes runs (then reloads the page, so the
// normal startup code builds the box). The active run's copy is refreshed before every switch and on page close.
(function () {
	var KEY = "ugRuns";
	var LIVE = ["customsets", "lasttimetrainer"];

	function read() {
		try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
	}
	function write(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
	function snapshot() {
		var o = { savedAt: Date.now() };
		LIVE.forEach(function (k) { o[k] = localStorage.getItem(k); });
		return o;
	}
	function state() {
		var s = read();
		if (!s || !s.runs || !s.active || !s.runs[s.active]) {
			// first use: whatever is in the box now becomes "Run 1"
			s = { active: "r1", runs: { r1: { name: "Run 1" } } };
			Object.assign(s.runs.r1, snapshot());
			write(s);
		}
		return s;
	}
	function storeActive(s) {
		Object.assign(s.runs[s.active], snapshot());
		write(s);
	}
	function applyRun(run) {
		LIVE.forEach(function (k) {
			if (run && run[k] != null) localStorage.setItem(k, run[k]);
			else localStorage.removeItem(k);
		});
	}
	function boxCount(run) {
		try {
			var sets = JSON.parse(run.customsets || "{}");
			return Object.keys(sets).reduce(function (n, sp) { return n + Object.keys(sets[sp]).length; }, 0);
		} catch (e) { return 0; }
	}
	function activate(s, id) {
		s.active = id;
		write(s);
		applyRun(s.runs[id]);
		location.reload();
	}
	function newId() { return "r" + Date.now().toString(36); }
	function nextName(s) {
		var n = Object.keys(s.runs).length + 1;
		var names = Object.keys(s.runs).map(function (k) { return s.runs[k].name; });
		while (names.indexOf("Run " + n) >= 0) n++;
		return "Run " + n;
	}

	function switchRun(id) {
		var s = state();
		if (id === s.active || !s.runs[id]) return;
		storeActive(s);
		activate(s, id);
	}
	function newRun() {
		var s = state();
		var name = prompt("Name for the new run (it starts with an empty box):", nextName(s));
		if (name === null) return;
		storeActive(s);
		var id = newId();
		s.runs[id] = { name: name.trim() || nextName(s), customsets: null, lasttimetrainer: null, savedAt: Date.now() };
		activate(s, id);
	}
	function renameRun() {
		var s = state();
		var name = prompt("Rename this run:", s.runs[s.active].name);
		if (name === null || !name.trim()) return;
		s.runs[s.active].name = name.trim();
		write(s);
		render();
	}
	function deleteRun() {
		var s = state();
		var ids = Object.keys(s.runs);
		if (ids.length < 2) { alert("This is your only run. Use \"Remove Pokémon from all boxes\" to empty it instead."); return; }
		var run = s.runs[s.active];
		if (!confirm("Delete \"" + run.name + "\" and its " + boxCount(snapshot()) + " Pokémon? This can't be undone.\n(Tip: Export it first to keep a backup file.)")) return;
		delete s.runs[s.active];
		activate(s, Object.keys(s.runs)[0]);
	}
	function exportRun() {
		var s = state();
		storeActive(s);
		var run = s.runs[s.active];
		var data = { format: "ug-calc-run", version: 1, name: run.name, customsets: run.customsets, lasttimetrainer: run.lasttimetrainer, savedAt: run.savedAt };
		var blob = new Blob([JSON.stringify(data)], { type: "application/json" });
		var a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = "UG run - " + run.name.replace(/[^\w \-]+/g, "") + ".json";
		document.body.appendChild(a);
		a.click();
		setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
	}
	function importRun(file) {
		var reader = new FileReader();
		reader.onload = function () {
			var data;
			try { data = JSON.parse(reader.result); } catch (e) { data = null; }
			if (!data || data.format !== "ug-calc-run") { alert("That file isn't a Universal Gold calc run."); return; }
			var s = state();
			storeActive(s);
			var id = newId();
			s.runs[id] = { name: (data.name || "Imported run") + "", customsets: data.customsets || null, lasttimetrainer: data.lasttimetrainer || null, savedAt: Date.now() };
			activate(s, id);
		};
		reader.readAsText(file);
	}

	var bar;
	function render() {
		if (!bar) return;
		var s = state();
		var sel = bar.querySelector("select");
		sel.innerHTML = "";
		Object.keys(s.runs).forEach(function (id) {
			var o = document.createElement("option");
			o.value = id;
			o.textContent = s.runs[id].name + (id === s.active ? "" : " (" + boxCount(s.runs[id]) + ")");
			if (id === s.active) o.selected = true;
			sel.appendChild(o);
		});
	}
	function button(label, title, fn) {
		var b = document.createElement("button");
		b.type = "button";
		b.textContent = label;
		b.title = title;
		b.addEventListener("click", fn);
		return b;
	}
	function buildUI() {
		// its own "Runs" box under Color Codes; falls back to the top of Team/Box
		var box = document.getElementById("ug-runs-box") || document.getElementById("trainer-mons");
		if (!box) return;
		bar = document.createElement("div");
		bar.id = "ug-runs";
		bar.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center;margin:2px 0";
		var label = document.createElement("label");
		label.textContent = "Run:";
		label.htmlFor = "ug-run-select";
		var sel = document.createElement("select");
		sel.id = "ug-run-select";
		sel.title = "Each run keeps its own box. Switching saves the current run first.";
		sel.addEventListener("change", function () { switchRun(sel.value); });
		var file = document.createElement("input");
		file.type = "file";
		file.accept = ".json,application/json";
		file.style.display = "none";
		file.addEventListener("change", function () { if (file.files[0]) importRun(file.files[0]); file.value = ""; });
		bar.appendChild(label);
		bar.appendChild(sel);
		bar.appendChild(button("New", "Start a new run with an empty box (the current run is saved)", newRun));
		bar.appendChild(button("Rename", "Rename this run", renameRun));
		bar.appendChild(button("Delete", "Delete this run", deleteRun));
		bar.appendChild(button("Export", "Download this run as a backup file", exportRun));
		bar.appendChild(button("Import", "Load a run from a backup file (added as a new run)", function () { file.click(); }));
		bar.appendChild(file);
		var legend = box.querySelector("legend");
		if (legend) box.insertBefore(bar, legend.nextSibling);   // right after the legend (appends if it's last)
		else box.insertBefore(bar, box.firstChild);
		render();
	}

	window.addEventListener("beforeunload", function () { try { storeActive(state()); } catch (e) {} });
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildUI);
	else buildUI();
	window.UGRuns = { state: state, switchRun: switchRun };
})();
