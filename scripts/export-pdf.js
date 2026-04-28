const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const URL = process.env.PDF_URL || "http://localhost:5500";
const OUTPUT_DIR = path.join(process.cwd(), "exports");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "book.pdf");

(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    console.log(`Opening: ${URL}`);

      const browser = await chromium.launch({
          headless: true,
            });

              const page = await browser.newPage({
                  viewport: {
                        width: 1200,
                              height: 1600,
                                  },
                                    });

                                      page.on("console", (msg) => {
                                          console.log(`[browser:${msg.type()}] ${msg.text()}`);
                                            });

                                              page.on("pageerror", (err) => {
                                                  console.error("[page error]", err);
                                                    });

                                                      await page.goto(URL, {
                                                          waitUntil: "networkidle",
                                                              timeout: 180000,
                                                                });

                                                                  await page.emulateMedia({ media: "print" });

                                                                    await page.evaluate(async () => {
                                                                        if (document.fonts && document.fonts.ready) {
                                                                              await document.fonts.ready;
                                                                                  }

                                                                                      const images = Array.from(document.images);
                                                                                          await Promise.all(
                                                                                                images.map((img) => {
                                                                                                        if (img.complete) return Promise.resolve();
                                                                                                                return new Promise((resolve) => {
                                                                                                                          img.onload = resolve;
                                                                                                                                    img.onerror = resolve;
                                                                                                                                            });
                                                                                                                                                  })
                                                                                                                                                      );
                                                                                                                                                        });

                                                                                                                                                          console.log("Exporting PDF...");

                                                                                                                                                            await page.pdf({
                                                                                                                                                                path: OUTPUT_FILE,
                                                                                                                                                                    printBackground: true,
                                                                                                                                                                        preferCSSPageSize: true,
                                                                                                                                                                            timeout: 180000,
                                                                                                                                                                              });

                                                                                                                                                                                await browser.close();

                                                                                                                                                                                  console.log(`Done: ${OUTPUT_FILE}`);
                                                                                                                                                                                  })().catch((err) => {
                                                                                                                                                                                    console.error("PDF export failed:");
                                                                                                                                                                                      console.error(err);
                                                                                                                                                                                        process.exit(1);
                                                                                                                                                                                        });