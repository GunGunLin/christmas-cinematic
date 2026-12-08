#!/usr/bin/env python3
"""Copy the bundled Christmas animation project into an empty destination."""
import argparse
from pathlib import Path
import shutil


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path, help='A new or empty folder for the project')
    args = parser.parse_args()
    source = Path(__file__).resolve().parents[1] / 'assets' / 'project'
    destination = args.destination.expanduser().resolve()

    if destination.is_relative_to(source) or source.is_relative_to(destination):
        parser.error('Choose a destination outside the bundled project.')
    if destination.exists() and (not destination.is_dir() or any(destination.iterdir())):
        parser.error(f'Destination is not an empty folder: {destination}')

    shutil.copytree(source, destination, dirs_exist_ok=True)
    print(destination)


if __name__ == '__main__':
    main()
