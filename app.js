function updatePageNumbers() {
  const pages = document.querySelectorAll(".page");
  pages.forEach((page, index) => {
    const footer = page.querySelector(".page-number");
    footer.textContent = "Page " + (index + 1);
  });
}

function shufflePages() {
  const book = document.getElementById("book");
  const pages = Array.from(book.children);

  pages.sort(() => Math.random() - 0.5);

  pages.forEach(p => book.appendChild(p));
  updatePageNumbers();
}

function sortByType() {
  const book = document.getElementById("book");
  const pages = Array.from(book.children);

  pages.sort((a, b) => {
    return a.dataset.type.localeCompare(b.dataset.type);
  });

  pages.forEach(p => book.appendChild(p));
  updatePageNumbers();
}

// Initial numbering
updatePageNumbers();