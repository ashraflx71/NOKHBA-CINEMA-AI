(() => {
  "use strict";
  const search = document.querySelector("[data-film-search]");
  const filters = [...document.querySelectorAll("[data-film-filter]")];
  const cards = [...document.querySelectorAll("[data-film-card]")];
  const count = document.querySelector("[data-film-count]");
  const empty = document.querySelector("[data-film-empty]");
  if (!search || !filters.length || !cards.length) return;

  let activeFilter = "all";
  const normalize = value => (value || "").toLocaleLowerCase("ar").trim();

  function render() {
    const query = normalize(search.value);
    let visible = 0;
    cards.forEach(card => {
      const category = (card.dataset.category || "").split(/\s+/);
      const haystack = normalize(card.textContent);
      const matchesFilter = activeFilter === "all" || category.includes(activeFilter);
      const matchesSearch = !query || haystack.includes(query);
      const show = matchesFilter && matchesSearch;
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (count) count.textContent = String(visible);
    if (empty) empty.hidden = visible !== 0;
  }

  filters.forEach(button => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filmFilter || "all";
      filters.forEach(item => {
        const selected = item === button;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      render();
    });
  });

  search.addEventListener("input", render);
  render();
})();