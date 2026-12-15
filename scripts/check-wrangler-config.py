#!/usr/bin/env python3
"""Validate the gateway Wrangler TOML using only Python's standard library."""
from __future__ import annotations

import sys
import tomllib
from pathlib import Path
from urllib.parse import urlparse


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"Wrangler configuration validation failed: {message}")


def resolve_config_path(argument: str | None, repository_root: Path) -> Path:
    """Resolve the requested config and reject paths (including symlinks) outside the repo."""
    requested = Path(argument) if argument else Path("gateway/wrangler.toml")
    candidate = requested if requested.is_absolute() else repository_root / requested
    try:
        resolved = candidate.resolve(strict=True)
        resolved.relative_to(repository_root)
    except (OSError, ValueError) as exc:
        raise SystemExit(
            "Wrangler configuration path must identify an existing file inside the repository."
        ) from exc
    require(resolved.is_file(), "configuration path must be a regular file")
    return resolved


def main() -> None:
    if len(sys.argv) > 2:
        raise SystemExit("Usage: check-wrangler-config.py [repository-relative-config-path]")

    repository_root = Path(__file__).resolve().parent.parent
    config_path = resolve_config_path(sys.argv[1] if len(sys.argv) == 2 else None,
                                      repository_root)
    try:
        config = tomllib.loads(config_path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError) as exc:
        raise SystemExit(f"Unable to parse {config_path}: {exc}") from exc

    require(config.get("name") == "nokhba-cinema-ai-gateway", "unexpected Worker name")
    require(config.get("main") == "src/index.js", "unexpected Worker entry point")
    # Wrangler environment tables (including inline tables) are parsed by
    # tomllib into the same semantic structure Wrangler consumes. Check every
    # named environment, not only the top-level defaults.
    require(config.get("workers_dev") is False, "workers_dev must remain false")
    require(config.get("preview_urls") is False, "preview_urls must remain false")

    environments = config.get("env", {})
    require(isinstance(environments, dict), "env must be a TOML table")
    for environment_name, environment in environments.items():
        require(isinstance(environment, dict),
                f"env.{environment_name} must be a TOML table")
        for setting in ("workers_dev", "preview_urls"):
            if setting not in environment:
                continue
            value = environment[setting]
            require(isinstance(value, bool),
                    f"env.{environment_name}.{setting} must be a boolean")
            require(value is False,
                    f"env.{environment_name}.{setting} must remain false")

    variables = config.get("vars", {})
    core_url = variables.get("AI_CORE_URL")
    parsed = urlparse(core_url or "")
    require(parsed.scheme == "https"
            and parsed.hostname == "nokhba-ai-core.ashraflx71.workers.dev"
            and parsed.path == "/api/ai"
            and parsed.port in (None, 443)
            and parsed.username is None
            and parsed.password is None
            and not parsed.query
            and not parsed.fragment,
            "AI_CORE_URL must be the exact HTTPS NOKHBA AI CORE /api/ai endpoint")

    bindings = config.get("durable_objects", {}).get("bindings", [])
    require(any(binding.get("name") == "IP_RATE_LIMITER"
                and binding.get("class_name") == "IpRateLimiter"
                for binding in bindings),
            "IP_RATE_LIMITER Durable Object binding is missing")

    migrations = config.get("migrations", [])
    require(any(migration.get("tag") == "v1"
                and "IpRateLimiter" in migration.get("new_sqlite_classes", [])
                for migration in migrations),
            "IpRateLimiter SQLite migration is missing")

    required_secrets = config.get("secrets", {}).get("required", [])
    require("CINEMA_APP_KEY" in required_secrets,
            "CINEMA_APP_KEY must remain a required runtime secret")

    print(f"Wrangler TOML syntax and gateway safety settings passed: {config_path}")


if __name__ == "__main__":
    main()
