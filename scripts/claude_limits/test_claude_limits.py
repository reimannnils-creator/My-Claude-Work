"""Tests für Zeitfenster, Feiertage, Ferien und das Auswerten des Limit-Ereignisses.

Ausführen aus diesem Ordner:  python3 -m unittest -v test_claude_limits
"""

from __future__ import annotations

import json
import unittest
from datetime import date, datetime

from probe import lese_limits
from tick import erinnerungszeile
from zeitfenster import BERLIN, Kalender, feiertage_hamburg, ostersonntag, soll_abgefragt_werden

KAL = Kalender.laden()


def t(s: str) -> datetime:
    return datetime.fromisoformat(s).replace(tzinfo=BERLIN)


class OstersonntagTest(unittest.TestCase):
    def test_bekannte_osterdaten(self):
        self.assertEqual(ostersonntag(2026), date(2026, 4, 5))
        self.assertEqual(ostersonntag(2027), date(2027, 3, 28))
        self.assertEqual(ostersonntag(2024), date(2024, 3, 31))


class FeiertageTest(unittest.TestCase):
    def test_karfreitag_und_pfingstmontag_2027(self):
        f = feiertage_hamburg(2027)
        self.assertIn(date(2027, 3, 26), f)  # Karfreitag
        self.assertIn(date(2027, 5, 17), f)  # Pfingstmontag (Ostern + 50)
        self.assertIn(date(2027, 10, 31), f)  # Reformationstag


class WochenendeTest(unittest.TestCase):
    def test_samstag_von_13_bis_20_ist_aktiv(self):
        # 2026-12-19 ist ein Samstag
        self.assertTrue(soll_abgefragt_werden(t("2026-12-19T13:00"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2026-12-19T13:03"), KAL)[0])  # nicht auf dem Raster
        self.assertTrue(soll_abgefragt_werden(t("2026-12-19T16:30"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2026-12-19T20:00"), KAL)[0])

    def test_wochenende_grenzen(self):
        self.assertFalse(soll_abgefragt_werden(t("2026-12-19T07:00"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2026-12-19T12:55"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2026-12-19T20:05"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2026-12-20T21:00"), KAL)[0])  # Sonntag abends

    def test_nicht_auf_dem_raster(self):
        ja, grund = soll_abgefragt_werden(t("2026-12-19T08:03"), KAL)
        self.assertFalse(ja)
        self.assertIn("Raster", grund)


class SchultagTest(unittest.TestCase):
    # 2027-02-08 ist ein Montag ohne Ferien und ohne Feiertag
    def test_montag_morgens_und_nachmittags(self):
        self.assertTrue(soll_abgefragt_werden(t("2027-02-08T07:00"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2027-02-08T08:00"), KAL)[0])  # Endzeit inklusive
        self.assertFalse(soll_abgefragt_werden(t("2027-02-08T08:05"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2027-02-08T11:00"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2027-02-08T14:00"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2027-02-08T20:00"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2027-02-08T20:05"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2027-02-08T06:55"), KAL)[0])

    def test_mittwoch_hat_mittags_schon_fruehen_schluss(self):
        # 2027-02-10 ist ein Mittwoch
        self.assertTrue(soll_abgefragt_werden(t("2027-02-10T12:00"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2027-02-10T19:55"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2027-02-10T11:55"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2027-02-10T08:30"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2027-02-10T14:30"), KAL)[0])  # Mittwoch-Fenster 12–20

    def test_mittwoch_zwischen_8_und_12_ist_still(self):
        self.assertFalse(soll_abgefragt_werden(t("2027-02-10T10:00"), KAL)[0])

    def test_mittwoch_bis_20_uhr(self):
        self.assertFalse(soll_abgefragt_werden(t("2027-02-10T20:05"), KAL)[0])


class RasterTest(unittest.TestCase):
    def test_rundet_auf_naechste_marke(self):
        from zeitfenster import auf_raster
        self.assertEqual(auf_raster(t("2027-02-08T20:31:40")), t("2027-02-08T20:30"))
        self.assertEqual(auf_raster(t("2027-02-08T08:02")), t("2027-02-08T08:00"))
        self.assertEqual(auf_raster(t("2027-02-08T08:03")), t("2027-02-08T08:05"))
        self.assertEqual(auf_raster(t("2027-02-08T07:01")), t("2027-02-08T07:00"))
        self.assertEqual(auf_raster(t("2027-02-08T20:36")), t("2027-02-08T20:35"))
        self.assertEqual(auf_raster(t("2027-02-08T13:56")), t("2027-02-08T13:55"))
        self.assertEqual(auf_raster(t("2027-02-08T13:58")), t("2027-02-08T14:00"))


class FerienTest(unittest.TestCase):
    def test_weihnachtsferien_machen_aus_dem_werktag_einen_freien_tag(self):
        # 2026-12-22 ist ein Dienstag in den Weihnachtsferien: 13:00–20:00 statt Schulfenster
        ja, grund = soll_abgefragt_werden(t("2026-12-22T15:00"), KAL)
        self.assertTrue(ja)
        self.assertIn("Weihnachtsferien", grund)
        self.assertFalse(soll_abgefragt_werden(t("2026-12-22T12:55"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2026-12-22T13:00"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2026-12-22T20:00"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2026-12-22T20:05"), KAL)[0])

    def test_erster_schultag_nach_den_ferien(self):
        # 2027-01-04 ist ein Montag, Ferien enden am 01.01.2027
        self.assertFalse(soll_abgefragt_werden(t("2027-01-04T11:00"), KAL)[0])
        self.assertTrue(soll_abgefragt_werden(t("2027-01-04T14:00"), KAL)[0])

    def test_halbjahrespause_ist_frei(self):
        # 2027-01-29 ist ein Freitag, Schule frei
        self.assertTrue(soll_abgefragt_werden(t("2027-01-29T10:00"), KAL)[0])

    def test_gesetzlicher_feiertag_ist_frei(self):
        # Karfreitag 2027 (26.03.2027, Freitag): frei, also 07:00–20:30 statt Schulfenster
        self.assertTrue(soll_abgefragt_werden(t("2027-03-26T11:00"), KAL)[0])
        self.assertFalse(soll_abgefragt_werden(t("2027-03-26T21:00"), KAL)[0])


class ProbeAuswertungTest(unittest.TestCase):
    # Form des echten Ereignisses aus dem Test am 16.12.2026
    BEISPIEL = {
        "type": "rate_limit_event",
        "rate_limit_info": {
            "status": "allowed",
            "resetsAt": 1797440400,
            "rateLimitType": "five_hour",
            "unifiedWindows": {
                "five_hour": {"utilization": 0.04, "resetsAt": 1797440400, "status": "allowed"},
                "seven_day": {"utilization": 0.27, "resetsAt": 1797872400, "status": "allowed"},
            },
        },
    }

    def test_liest_beide_fenster_und_rechnet_in_prozent(self):
        zeilen = ["rubbish", json.dumps({"type": "system"}), json.dumps(self.BEISPIEL)]
        limits = lese_limits(zeilen)
        self.assertEqual(limits["fuenf_stunden"]["auslastung_prozent"], 4.0)
        self.assertEqual(limits["woche"]["auslastung_prozent"], 27.0)
        self.assertEqual(limits["woche"]["reset_unix"], 1797872400)

    def test_nimmt_das_letzte_ereignis(self):
        spaet = json.loads(json.dumps(self.BEISPIEL))
        spaet["rate_limit_info"]["unifiedWindows"]["five_hour"]["utilization"] = 0.5
        limits = lese_limits([json.dumps(self.BEISPIEL), json.dumps(spaet)])
        self.assertEqual(limits["fuenf_stunden"]["auslastung_prozent"], 50.0)

    def test_ohne_ereignis_kommt_nichts_zurueck(self):
        self.assertIsNone(lese_limits(['{"type":"result"}', "kaputt"]))

    def test_erinnerungszeile_format(self):
        limits = lese_limits([json.dumps(self.BEISPIEL)])
        zeile = erinnerungszeile(t("2026-12-16T13:25"), "Schultag, Fenster 14:00–20:00", limits)
        self.assertIn("16.12.2026 13:25", zeile)
        self.assertIn("5-Std-Limit: 4,0 %", zeile)
        self.assertIn("Wochen-Limit: 27,0 %", zeile)


if __name__ == "__main__":
    unittest.main()
