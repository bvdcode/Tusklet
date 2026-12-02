import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "vite";
import { taskListIcons } from "../src/features/tasks/taskListIcons.ts";
import { brandColors } from "../src/shared/brandColors.ts";

function svgContent(markup: string) {
  const match = /<svg\b[^>]*>([\s\S]*?)<\/svg>/.exec(markup);
  if (!match) {
    throw new Error("Expected an SVG icon");
  }
  return match[1];
}

function invitationImage(logo: string, icon?: string) {
  const symbol = icon
    ? `<svg x="486" y="201" width="228" height="228" viewBox="0 0 24 24" fill="#F1F4FF" color="#F1F4FF">${icon}</svg>
       <svg x="54" y="46" width="82" height="82" viewBox="0 0 64 64">${logo}</svg>`
    : `<svg x="471" y="186" width="258" height="258" viewBox="0 0 64 64">${logo}</svg>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#101521"/>
    <rect x="428" y="143" width="344" height="344" rx="86" fill="${brandColors.blue}" fill-opacity=".18"
          stroke="${brandColors.blue}" stroke-opacity=".45" stroke-width="2"/>
    ${symbol}
  </svg>`;
}

export default function listInvitationImages(): Plugin {
  return {
    name: "list-invitation-images",
    apply: "build",
    async generateBundle() {
      const { Resvg } = await import("@resvg/resvg-js");
      const logo = svgContent(
        readFileSync(
          new URL("../src/shared/assets/tusklet.svg", import.meta.url),
          "utf8",
        ),
      );
      const illustrations = [
        { name: "Tusklet", svg: invitationImage(logo) },
        ...taskListIcons.map(({ id, Icon }) => ({
          name: id,
          svg: invitationImage(
            logo,
            svgContent(renderToStaticMarkup(createElement(Icon))),
          ),
        })),
      ];
      for (const { name, svg } of illustrations) {
        this.emitFile({
          type: "asset",
          fileName: `list-previews/${name}.png`,
          source: new Resvg(svg, { font: { loadSystemFonts: false } })
            .render()
            .asPng(),
        });
      }
    },
  };
}
