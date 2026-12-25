# Playwright's own image, with every browser it drives, and the Python that serve.py needs.
FROM mcr.microsoft.com/playwright:v1.66.1-noble
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
