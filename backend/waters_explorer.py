"""Waters // How it all connects — content for the "What is Waters?" conference kiosk.

Company facts come only from public Waters sources (listed in SOURCES). Visitors are anonymous,
so the story ends with a choice from everyday life rather than anyone's record.
"""

from __future__ import annotations

from backend.models import Joiner, RoleType
from backend.team_directory import _DEFAULT, _TEAMS
from backend.waters_divisions import BEYOND_LCMS, DIVISION_SOURCES, DIVISIONS, IMPACT_DIVISIONS, IMPACT_MORE, TOGETHER, UNIVERSE

SOURCES = (
    {
        "label": "Waters completes combination with BD's Biosciences & Diagnostic Solutions (Feb 2026)",
        "url": "https://www.prnewswire.com/news-releases/waters-completes-combination-with-bds-biosciences--diagnostic-solutions-businesses-302682583.html",
    },
    {
        "label": "waters.com — Advancing biosciences, diagnostics & analytical science",
        "url": "https://www.waters.com/nextgen/us/en/c/promo/combination.html",
    },
    {
        "label": "Waters opens Global Capability Center in Bengaluru (Dec 2023)",
        "url": "https://ir.waters.com/News--Events/newsroom/news-details/2023/Waters-Corporation-Opens-New-State-of-the-Art-Global-Capability-Center-in-Bengaluru-India/default.aspx",
    },
    {"label": "waters.com — Careers: global locations", "url": "https://www.waters.com/careers"},
    *DIVISION_SOURCES,
)

COMPANY = {
    "name": "Waters",
    "tagline": "A global leader in life sciences and diagnostics.",
    "summary": (
        "Waters develops technologies, informatics and services across four divisions — "
        "analytical sciences, biosciences, diagnostics and materials sciences — that help "
        "scientists and clinicians understand complex samples and make important decisions, "
        "from releasing safe medicines to diagnosing infections and designing better materials."
    ),
    "colleagues": "~16,000",
    "divisions": list(DIVISIONS),
}

SCIENCE = {
    "id": "science",
    "index": "01",
    "label": "What does Waters do?",
    "title": "The science",
    "lead": COMPANY["summary"],
    "simple": (
        "Think of it as helping people work out exactly what's inside a sample, a cell, an "
        "infection or a material — and trust the answer."
    ),
    "together": TOGETHER,
    "headline": ["What's", "inside?"],
    "intro": (
        "Every medicine, meal and diagnosis starts with one question: what is this made of? "
        "Waters builds the instruments and software that answer it, precisely and reliably."
    ),
    "steps": [
        {"name": "Separate", "line": "A sample is a mixture. Liquid chromatography pulls it apart, one compound at a time.", "ride": "lc"},
        {"name": "Identify", "line": "Mass spectrometry weighs each molecule, so we know exactly what's there and how much.", "ride": "ms"},
        {"name": "Decide", "line": "Informatics turns the signals into results a lab can trust and act on."},
    ],
    "division_lines": [
        {"name": "Analytical Sciences", "line": "What's in a sample."},
        {"name": "Biosciences", "line": "How cells behave."},
        {"name": "Advanced Diagnostics", "line": "What's making someone ill."},
        {"name": "Materials Sciences", "line": "How materials perform."},
    ],
    "explore": [
        {
            "name": "Liquid chromatography",
            "simple": "Enter the experiment — inject a sample and watch compounds separate.",
            "goto": "technology",
        },
        {
            "name": "Mass spectrometry",
            "simple": "Follow the sample into the analyzer — ions split by mass-to-charge.",
            "goto": "technology",
        },
        {
            "name": "Informatics",
            "simple": "Software that turns instrument signals into answers a lab can trust.",
            "deeper": (
                "Instruments produce raw signals. Lab software (for example Empower chromatography "
                "data software and the waters_connect platform) captures that data, processes it into "
                "results and keeps an audit trail — essential in regulated labs such as pharma QC."
            ),
        },
    ],
}

IMPACT = {
    "id": "impact",
    "index": "02",
    "label": "Why does it matter?",
    "title": "From lab → real world",
    "lead": (
        "Waters technologies sit behind decisions that reach everyday life. "
        "The goal isn't just measurement — it's helping scientists make better decisions."
    ),
    "areas": [
        {**area, "divisions": divs}
        for area, divs in zip(
            (
                {"name": "Medicines", "what": "Checking that effective, high-quality medicines are ready for release."},
                {"name": "Food & water", "what": "Helping ensure the safety of what we eat and drink."},
                {"name": "Diagnostics", "what": "Detecting diseases earlier, identifying infections and guiding treatment."},
                {"name": "Antibiotic resistance", "what": "Finding which antibiotics will still work against an infection."},
            ),
            IMPACT_DIVISIONS,
        )
    ],
    "more": list(IMPACT_MORE),
    "headline": ["From lab", "to life."],
    "intro": (
        "You'll rarely see Waters by name, but its science sits behind decisions that reach "
        "millions of people every day."
    ),
    "cards": [
        {"name": "Medicines", "line": "Every batch checked for purity and the right dose before it reaches a pharmacy."},
        {"name": "Food & water", "line": "Screened for pesticides, PFAS and contaminants you could never see or taste."},
        {"name": "Diagnostics", "line": "Diseases detected earlier, from newborn screening to identifying infections."},
        {"name": "Antibiotic resistance", "line": "Finding which antibiotic will still work, so patients get the right one first time."},
    ],
    "closing": ["It's not just measurement.", "It's better decisions."],
}

TECHNOLOGY = {
    "id": "technology",
    "index": "03",
    "label": "The technology",
    "title": "Inside the chambers",
    "lead": (
        "Analytical Sciences runs on two core ideas, LC and MS — start there. Then look inside "
        "the core technology of the other three divisions."
    ),
    "beyond": list(BEYOND_LCMS),
    "universe": UNIVERSE,
    "chambers": [
        {
            "name": "Liquid chromatography",
            "short": "LC",
            "steps": ["Separate", "Analyze", "Understand"],
            "simple": (
                "Imagine a race where every ingredient in a sample runs at a different speed — "
                "so they cross the finish line one at a time and you can look at each on its own."
            ),
            "deeper": (
                "A liquid (the mobile phase) pushes the sample through a column packed with tiny "
                "particles (the stationary phase). Molecules that stick to the particles more move "
                "slower, so each compound leaves the column at its own retention time. A detector "
                "draws each one as a peak — the chromatogram. UPLC uses smaller particles at higher "
                "pressure for faster, sharper separations."
            ),
        },
        {
            "name": "Mass spectrometry",
            "short": "MS",
            "steps": ["Identify", "Measure", "Understand"],
            "simple": (
                "A very precise scale for molecules. Weigh something that small accurately enough "
                "and you know exactly what it is — and how much of it is there."
            ),
            "deeper": (
                "Molecules are given an electric charge (ionised), then sorted by their mass-to-charge "
                "ratio (m/z) and counted. The resulting spectrum is a fingerprint that identifies the "
                "molecule; the signal size tells you the quantity. Put LC in front (LC-MS) and you "
                "separate first, then identify each compound as it arrives."
            ),
        },
    ],
}

SITES = (
    {"id": "milford", "name": "Milford", "country": "USA", "lat": 42.14, "lon": -71.52, "hq": True,
     "what": "Global headquarters in Massachusetts."},
    {"id": "wilmslow", "name": "Wilmslow", "country": "UK", "lat": 53.33, "lon": -2.23,
     "what": "One of Waters' listed global locations, near Manchester."},
    {"id": "wexford", "name": "Wexford", "country": "Ireland", "lat": 52.34, "lon": -6.46,
     "what": "One of Waters' listed global locations in the south-east of Ireland."},
    {"id": "bengaluru", "name": "Bengaluru", "country": "India", "lat": 12.93, "lon": 77.68,
     "what": (
         "Global Capability Center, opened Dec 2023 at RMZ Ecoworld — software engineering, "
         "technology & product development, data analytics and IT for the whole enterprise."
     ),
     "layers": ["Teams", "Technology", "Operations", "People"]},
)

WORLD = {
    "id": "world",
    "index": "04",
    "label": "Waters around the world",
    "title": "A global science company",
    "lead": f"About {COMPANY['colleagues'][1:]} colleagues, working with customers around the world.",
}

PEOPLE_NODES = (
    {"id": "scientists", "name": "Scientists", "what": "Chemistry, physics and biology experts who shape what the instruments can do."},
    {"id": "engineers", "name": "Engineers", "what": "Design the hardware and keep the infrastructure running."},
    {"id": "software", "name": "Software", "what": "Build the apps, instrument software and platforms."},
    {"id": "data", "name": "Data", "what": "Turn data into insight — for customers and for Waters itself."},
    {"id": "operations", "name": "Operations", "what": "Make, ship and support products reliably."},
    {"id": "sales", "name": "Sales", "what": "Help labs find the right solution for their science."},
    {"id": "service", "name": "Service", "what": "Install, maintain and fix instruments in customer labs."},
    {"id": "business", "name": "Business", "what": "Finance, strategy and planning that keep the company moving."},
    {"id": "hr", "name": "HR", "what": "Hire, onboard and grow the people who do all of the above."},
)

PEOPLE = {
    "id": "people",
    "index": "05",
    "label": "Who works here?",
    "title": "An ecosystem",
    "lead": "Waters isn't one kind of job. It's an ecosystem of people, technology and science.",
}

_BUSINESS_AREA = {
    "Engineering": "Technology & Product Development",
    "Product": "Technology & Product Development",
    "Data Science": "Data & Analytics",
    "Data Engineering": "Data & Analytics",
    "IT Infrastructure": "Information Technology",
    "Security": "Information Technology",
    "Human Resources": "People & Culture",
    "Finance": "Business Operations",
    "Operations": "Business Operations",
    "Marketing": "Commercial",
    "Sales": "Commercial",
}

YOU = {
    "id": "you",
    "index": "06",
    "label": "Where you meet Waters",
    "title": "And you?",
    "lead": "Pick something from your own day and follow it back to the science.",
    "choices": [
        {
            "id": "water",
            "name": "I drank some water",
            "short": "A glass of water",
            "division": "Analytical Sciences",
            "science": "Chromatography and mass spectrometry",
            "check": "PFAS and other contaminants",
            "line": "Labs separate a water sample, then weigh what's in it, to find contaminants you could never see or taste.",
        },
        {
            "id": "vaccine",
            "name": "I've had a vaccine",
            "short": "A vaccine",
            "division": "Biosciences",
            "science": "Flow cytometry",
            "check": "How immune cells respond",
            "line": "Vaccine researchers read immune cells one at a time to see which ones respond, and how.",
        },
        {
            "id": "infection",
            "name": "I've been tested for an infection",
            "short": "An infection test",
            "division": "Advanced Diagnostics",
            "science": "Identification and susceptibility testing",
            "check": "What's causing it, and what will treat it",
            "line": "Clinical labs detect the organism, name it, then find the medicine that will stop it.",
        },
        {
            "id": "battery",
            "name": "I charged my phone",
            "short": "A phone battery",
            "division": "Materials Sciences",
            "science": "Thermal analysis",
            "check": "How battery materials handle heat",
            "line": "Battery makers heat tiny samples under control to learn when a material stays stable and when it doesn't.",
        },
    ],
}

FINALE = {
    "line": "Now you know what's inside.",
    "sub": "Every day, labs around the world use Waters technology to answer that same question.",
}


def _choice(c: dict) -> dict:
    return {
        **c,
        "chain": [
            {"level": "Company", "name": COMPANY["name"]},
            {"level": "Division", "name": c["division"]},
            {"level": "The science", "name": c["science"]},
            {"level": "What it checks", "name": c["check"]},
            {"level": "You", "name": c["short"]},
        ],
    }


def your_place(j: Joiner) -> dict:
    """Where a joiner sits in the company, for IRA's personal context."""
    return {
        "role_title": f"{j.department} {'Intern' if j.role_type == RoleType.INTERN else 'Associate'}",
        "team": _TEAMS.get(j.department, _DEFAULT)[0],
        "business_area": _BUSINESS_AREA.get(j.department, "Business Operations"),
    }


def build() -> dict:
    return {
        "title": "Waters // How it all connects",
        "company": COMPANY,
        "components": [
            SCIENCE,
            IMPACT,
            TECHNOLOGY,
            {**WORLD, "sites": list(SITES)},
            {**PEOPLE, "nodes": list(PEOPLE_NODES)},
            {**YOU, "choices": [_choice(c) for c in YOU["choices"]]},
        ],
        "finale": FINALE,
        "sources": list(SOURCES),
    }
