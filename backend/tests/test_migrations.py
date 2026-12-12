from pathlib import Path

from alembic.config import Config
from sqlalchemy import create_engine, inspect

from alembic import command


def test_alembic_upgrade_check_downgrade_cycle(tmp_path: Path):
    db_file = tmp_path / "alembic_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)

    command.upgrade(alembic_cfg, "head")
    command.check(alembic_cfg)

    engine = create_engine(db_url)
    tables = set(inspect(engine).get_table_names())
    assert {"users", "events", "bookings", "alembic_version"}.issubset(tables)
    engine.dispose()

    command.downgrade(alembic_cfg, "base")

    engine = create_engine(db_url)
    tables_after_downgrade = set(inspect(engine).get_table_names())
    assert "users" not in tables_after_downgrade
    assert "events" not in tables_after_downgrade
    assert "bookings" not in tables_after_downgrade
    engine.dispose()

    command.upgrade(alembic_cfg, "head")
