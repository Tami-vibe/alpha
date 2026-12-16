import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("dev", pathlib.Path(__file__).with_name("dev.py"))
dev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dev)
ID = "ab" * 24


class FirstProject(unittest.TestCase):
    def test_uses_the_accounts_own_first_project(self):
        self.assertEqual(dev.first_project([{"projectId": ID}, {"projectId": "cd" * 24}]), ID)

    def test_skips_malformed_rows(self):
        self.assertEqual(dev.first_project([{}, {"projectId": "../x"}, "text", {"projectId": ID}]), ID)

    def test_empty_or_invalid_listing_stops_with_guidance(self):
        for rows in ([], None, {"projectId": ID}, [{"projectId": "short"}]):
            with self.assertRaises(SystemExit) as stop:
                dev.first_project(rows)
            self.assertIn("ALPHABETA_PROJECT", str(stop.exception))

    def test_no_project_id_is_embedded_in_the_script(self):
        text = pathlib.Path(dev.__file__).read_text()
        self.assertNotRegex(text, r"[0-9a-f]{48}")

    def test_no_sha256_password_hashing_in_dev_init(self):
        text = pathlib.Path(dev.__file__).read_text()
        self.assertNotIn("sha256", text)
        self.assertIn("hash-password", text)
        self.assertIn("migrate-users", text)


if __name__ == "__main__":
    unittest.main()
