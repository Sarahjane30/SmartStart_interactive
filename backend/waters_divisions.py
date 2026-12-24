"""The four Waters divisions, as the kiosk's "Explore the science" chapter tells them.

Every division has the same shape: a tagline, a few steps with a live scene, and 3D films
("See the instrument", "Become the sample"). Analytical Sciences covers two instruments, so its
films belong to each step; the other divisions' films cover the whole division. Visuals are
illustrative simulations built from public sources (see DIVISION_SOURCES).
"""

from __future__ import annotations

DIVISION_SOURCES = (
    {"label": "waters.com — Analytical Sciences: LC, MS, columns and informatics", "url": "https://www.waters.com/"},
    {"label": "TA Instruments — thermal analysis, rheology and microcalorimetry", "url": "https://www.tainstruments.com/"},
    {"label": "BD Biosciences — flow cytometry, reagents and single-cell analysis", "url": "https://www.bdbiosciences.com/"},
    {"label": "BD — microbiology, molecular and point-of-care diagnostics", "url": "https://www.bd.com/"},
)


def _instrument(track: str, what: str) -> dict:
    return {"label": "See the instrument", "track": track, "what": what}


def _become(track: str, what: str) -> dict:
    return {"label": "Become the sample", "track": track, "what": what}


UNIVERSE = {
    "title": "Explore the science",
    "intro": "Four divisions. Four ways of seeing the unseen.",
    "note": "Illustrative simulations",
    "areas": [
        {
            "id": "analytical",
            "division": "Analytical Sciences",
            "accent": "cyan",
            "visual": "column",
            "subtitle": "Separate and identify molecules",
            "tagline": "Seeing what's inside a sample, molecule by molecule.",
            "steps": [
                {
                    "id": "lc",
                    "title": "Separate · LC",
                    "heading": "Liquid chromatography",
                    "text": "A liquid pushes the sample through a packed column. Each compound travels at its own speed, so they come out one at a time.",
                    "try": "Each band that leaves the column becomes a peak.",
                    "films": [
                        _instrument("observe-lc", "The LC system, opened up part by part."),
                        _become("ride-lc", "Pick a molecule and race through the column."),
                    ],
                },
                {
                    "id": "ms",
                    "title": "Identify · MS",
                    "heading": "Mass spectrometry",
                    "text": "Molecules are given an electric charge, then filtered by mass-to-charge ratio (m/z). The result shows what each one is and how much is there.",
                    "try": "Only one mass gets through the filter at a time.",
                    "films": [
                        _instrument("observe-ms", "Ion source, filter and detector, opened up."),
                        _become("ride-ms", "Take a charge and fly through the filter."),
                    ],
                },
            ],
        },
        {
            "id": "biosciences",
            "division": "Biosciences",
            "accent": "violet",
            "visual": "flow",
            "subtitle": "Read cells one at a time",
            "tagline": "Understanding the complexity of life, one cell at a time.",
            "films": [
                _instrument("ride-bio", "A flow cytometer, from sample tube to plot."),
                _become("self-bio", "Pick a cell and cross the laser."),
            ],
            "steps": [
                {
                    "id": "label",
                    "title": "Label",
                    "heading": "Tag the cells",
                    "text": "Antibodies carry glowing tags to the cells. Each one sticks to a single marker, so different cell types light up in different colours.",
                    "try": "Watch the antibodies find their cells.",
                },
                {
                    "id": "interrogate",
                    "title": "Measure",
                    "heading": "Single file past the laser",
                    "text": "The sample is squeezed into a stream one cell wide. As each cell crosses the laser, detectors read its size, its complexity and its glow.",
                    "try": "Each crossing becomes a pulse.",
                },
                {
                    "id": "analyse",
                    "title": "Count",
                    "heading": "One cell, one dot",
                    "text": "Every cell becomes a dot. Cells of the same type gather together, so scientists can count each group.",
                    "try": "Tap a cluster to count it.",
                },
            ],
        },
        {
            "id": "diagnostics",
            "division": "Advanced Diagnostics",
            "accent": "mint",
            "visual": "culture",
            "subtitle": "Find an infection and what treats it",
            "tagline": "From a patient's sample to an answer a clinician can act on.",
            "films": [
                _instrument("ride-dx", "From the culture bottle to the right antibiotic."),
                _become("self-dx", "Be the microbe the lab is looking for."),
            ],
            "steps": [
                {
                    "id": "culture",
                    "title": "Detect",
                    "heading": "Grow and detect",
                    "text": "A patient's blood goes into a bottle of nutrients. If microbes are present they multiply and give off gas, and a sensor raises the alarm.",
                    "try": "Watch the signal rise as the hours pass.",
                },
                {
                    "id": "identify",
                    "title": "Identify",
                    "heading": "Name the organism",
                    "text": "Every organism has a molecular fingerprint: a pattern of peaks. The closest match in a reference library gives it a name.",
                    "try": "Watch the fingerprint find its match.",
                },
                {
                    "id": "susceptibility",
                    "title": "Treat",
                    "heading": "Choose the antibiotic",
                    "text": "The organism is grown with different amounts of an antibiotic. The lowest amount that stops it shows whether that medicine can work.",
                    "try": "Tap an antibiotic to see its result.",
                },
            ],
        },
        {
            "id": "materials",
            "division": "Materials Sciences",
            "accent": "blue",
            "visual": "lattice",
            "subtitle": "Learn how materials behave",
            "tagline": "Knowing how a material will behave before it's put to work.",
            "films": [
                _instrument("ride-mat", "Heat a sample, twist it, then weigh it as it heats."),
            ],
            "steps": [
                {
                    "id": "heat",
                    "title": "Heat",
                    "heading": "Heat it",
                    "text": "The sample is warmed while the instrument measures the heat it takes in. Melting takes extra heat, so it shows up as a peak.",
                    "try": "Watch the order break down at the peak.",
                },
                {
                    "id": "flow",
                    "title": "Flow",
                    "heading": "Make it flow",
                    "text": "The material is twisted between two plates. A solid pushes back at once; a liquid lags behind. Most materials sit in between.",
                    "try": "Slide from solid to liquid.",
                },
                {
                    "id": "weigh",
                    "title": "Weigh",
                    "heading": "Weigh it while heating",
                    "text": "The sample is weighed as it heats. Each drop shows something leaving it: first moisture, then parts that break down.",
                    "try": "Follow the weight as it heats up.",
                },
            ],
        },
    ],
}
