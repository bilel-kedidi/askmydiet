// Shows the page in the visitor's language (English or French), remembers a manual choice, and updates <html lang>.
(function () {
  var SUPPORTED = ["en", "fr"];
  var stored = null;
  try { stored = localStorage.getItem("lang"); } catch (e) { /* private mode */ }
  var guess = (navigator.language || "en").slice(0, 2).toLowerCase();
  var lang = SUPPORTED.indexOf(stored) >= 0 ? stored : SUPPORTED.indexOf(guess) >= 0 ? guess : "en";

  function apply(l) {
    document.documentElement.lang = l;
    document.querySelectorAll(".lang").forEach(function (el) { el.hidden = el.getAttribute("lang") !== l; });
    document.querySelectorAll(".langs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === l)); });
    var t = document.documentElement.dataset["title" + l.charAt(0).toUpperCase() + l.slice(1)];
    if (t) document.title = t;
  }
  document.querySelectorAll(".langs button").forEach(function (b) {
    b.addEventListener("click", function () {
      lang = b.dataset.lang;
      try { localStorage.setItem("lang", lang); } catch (e) { /* ignore */ }
      apply(lang);
    });
  });
  apply(lang);
})();
