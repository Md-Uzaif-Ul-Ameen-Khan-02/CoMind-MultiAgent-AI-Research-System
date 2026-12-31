import re
from concurrent.futures import ThreadPoolExecutor

from agents import writer_chain, critic_chain
from tools import scrape_url, web_search


def research_steps(topic: str):
    """Yields (step, status, output) as each agent starts and finishes."""
    # Call the tools directly: no LLM is needed to run a search or open a URL
    yield "search", "running", ""
    search = web_search.invoke(topic)
    yield "search", "done", search

    yield "reader", "running", ""
    urls = re.findall(r"^URL: (\S+)", search, re.MULTILINE)[:3]
    with ThreadPoolExecutor() as pool:  # scrape the pages at the same time
        pages = list(pool.map(scrape_url.invoke, urls))
    scraped = "\n\n".join(f"URL: {u}\n{text}" for u, text in zip(urls, pages))
    yield "reader", "done", scraped

    yield "writer", "running", ""
    report = writer_chain.invoke({
        "topic": topic,
        "research": f"SEARCH RESULTS:\n{search}\n\nDETAILED SCRAPED CONTENT:\n{scraped}",
    })
    yield "writer", "done", report

    yield "critic", "running", ""
    feedback = critic_chain.invoke({"report": report})
    yield "critic", "done", feedback


def run_research_pipeline(topic: str) -> dict:
    keys = {"search": "search_results", "reader": "scraped_content",
            "writer": "report", "critic": "feedback"}
    state = {}
    for step, status, output in research_steps(topic):
        if status == "running":
            print(f"\n{'=' * 50}\n{step} is working ...\n{'=' * 50}")
        else:
            state[keys[step]] = output
            print(output)
    return state


if __name__ == "__main__":
    run_research_pipeline(input("\nEnter a research topic: "))