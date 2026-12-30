import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Credits" };

/** The licence both works below are shared under. It has to travel with them. */
const MIT = [
  "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the \u201cSoftware\u201d), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:",
  "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.",
  "THE SOFTWARE IS PROVIDED \u201cAS IS\u201d, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.",
];

export default function CreditsPage() {
  return (
    <LegalPage title="Credits">
      <LegalSection title="3D exercise demos">
        <p>
          The moving figures, their movements and the player that draws them come from{" "}
          <a href="https://github.com/cihataykas/talktofit-3d-exercises" target="_blank" rel="noreferrer">
            TalktoFit 3D Exercises
          </a>
          . Copyright (c) 2026 Mustafa Cihat Aykaş. MIT License.
        </p>
        <p>
          The gym machines, benches and cable towers in them come from{" "}
          <a href="https://github.com/devteamdrew/gym3d" target="_blank" rel="noreferrer">
            gym3d
          </a>
          . Copyright (c) 2026 devteamdrew. MIT License.
        </p>
        <p>The demos show how a movement usually looks. They are not coaching or medical advice.</p>
      </LegalSection>

      <LegalSection title="MIT License">
        {MIT.map((paragraph) => (
          <p key={paragraph.slice(0, 24)}>{paragraph}</p>
        ))}
      </LegalSection>
    </LegalPage>
  );
}
