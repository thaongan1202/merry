from pipeline.config import log_level
from pipeline.utils.logger import configure


def main() -> None:
    level = log_level()
    configure(level)
    print("MerryMetrics | Phase 0 initialization complete")
    print(f"Configuration loaded ({level})")
    print("Planned: extract → transform → quality → load → SQL analytics → JSON export")
    print("ETL pending. No stages executed.")


if __name__ == "__main__":
    main()
