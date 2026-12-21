package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func newTestServer(t *testing.T) (*vault, *httptest.Server) {
	t.Helper()
	v := newVault(t.TempDir(), "test-secret")
	return v, httptest.NewServer(buildMux(v))
}

const testUser = "plex-abc123"

func TestMergeLWWAndTombstone(t *testing.T) {
	v, _ := newTestServer(t)
	s, err := v.get("unit")
	if err != nil {
		t.Fatal(err)
	}

	card := json.RawMessage(`{"id":969681,"title":"Человек-паук"}`)

	// первая запись
	if got := s.merge([]Mark{{List: "viewed", CardID: "movie:969681", Card: card, Updated: 1000}}); got != 1 {
		t.Fatalf("первая запись: applied=%d, хочу 1", got)
	}
	// старая не перебивает новую
	if got := s.merge([]Mark{{List: "viewed", CardID: "movie:969681", Updated: 500}}); got != 0 {
		t.Fatalf("старая запись: applied=%d, хочу 0", got)
	}
	// tombstone новее — побеждает
	if got := s.merge([]Mark{{List: "viewed", CardID: "movie:969681", Updated: 2000, Deleted: true}}); got != 1 {
		t.Fatalf("tombstone: applied=%d, хочу 1", got)
	}
	if m := s.all(); len(m) != 1 || !m[0].Deleted {
		t.Fatalf("после tombstone: %+v", m)
	}
	// битые записи (без списка/ид/времени) молча пропускаются
	if got := s.merge([]Mark{{List: "", CardID: "x", Updated: 1}, {List: "viewed", Updated: 1}}); got != 0 {
		t.Fatalf("битые: applied=%d, хочу 0", got)
	}
}

func TestHTTPRoundtripAndAuth(t *testing.T) {
	_, srv := newTestServer(t)
	defer srv.Close()

	// без ключа пользователя (прошлый общий путь) — 404, данных не отдаёт
	if resp, err := http.Get(srv.URL + "/m/test-secret/"); err != nil || resp.StatusCode != 404 {
		t.Fatalf("общий путь: resp=%v err=%v", resp, err)
	}

	// чужой секрет — 404
	if resp, err := http.Get(srv.URL + "/m/wrong/" + testUser + "/"); err != nil || resp.StatusCode != 404 {
		t.Fatalf("чужой секрет: resp=%v err=%v", resp, err)
	}

	// незнакомый ключ — 200 с пустым дампом (клиент начинает выгрузку локального)
	resp, err := http.Get(srv.URL + "/m/test-secret/" + testUser + "/")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("get пустого: %v %v", resp, err)
	}
	var empty []Mark
	if err := json.NewDecoder(resp.Body).Decode(&empty); err != nil || len(empty) != 0 {
		t.Fatalf("пустой стор: %v %v", empty, err)
	}

	// пишем
	body, _ := json.Marshal([]Mark{{List: "history", CardID: "movie:123", Card: json.RawMessage(`{"id":123}`), Updated: 1}})
	resp, err = http.Post(srv.URL+"/m/test-secret/"+testUser+"/", "application/json", bytes.NewReader(body))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("post: %v %v", resp, err)
	}

	// читаем
	resp, err = http.Get(srv.URL + "/m/test-secret/" + testUser + "/")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("get: %v %v", resp, err)
	}
	var all []Mark
	if err := json.NewDecoder(resp.Body).Decode(&all); err != nil {
		t.Fatal(err)
	}
	if len(all) != 1 || all[0].List != "history" {
		t.Fatalf("дамп: %+v", all)
	}
}

// один секрет — разные люди: сторы не видят друг друга, файл — на ключ
func TestPerUserStoresIsolated(t *testing.T) {
	dir := t.TempDir()
	srv := httptest.NewServer(buildMux(newVault(dir, "test-secret")))
	defer srv.Close()

	post := func(user, list string) {
		t.Helper()
		body, _ := json.Marshal([]Mark{{List: list, CardID: "movie:1", Updated: 10}})
		resp, err := http.Post(srv.URL+"/m/test-secret/"+user+"/", "application/json", bytes.NewReader(body))
		if err != nil || resp.StatusCode != 200 {
			t.Fatalf("post %s: %v %v", user, resp, err)
		}
	}
	get := func(user string) []Mark {
		t.Helper()
		resp, err := http.Get(srv.URL + "/m/test-secret/" + user + "/")
		if err != nil || resp.StatusCode != 200 {
			t.Fatalf("get %s: %v %v", user, resp, err)
		}
		var all []Mark
		if err := json.NewDecoder(resp.Body).Decode(&all); err != nil {
			t.Fatal(err)
		}
		return all
	}

	post("alice", "history")
	post("bob", "viewed")

	if a := get("alice"); len(a) != 1 || a[0].List != "history" {
		t.Fatalf("alice видит чужое: %+v", a)
	}
	if b := get("bob"); len(b) != 1 || b[0].List != "viewed" {
		t.Fatalf("bob видит чужое: %+v", b)
	}
	for _, name := range []string{"alice.json", "bob.json"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Fatalf("файл стора %s: %v", name, err)
		}
	}

	// tombstone от одного не трогает другого
	body, _ := json.Marshal([]Mark{{List: "history", CardID: "movie:1", Updated: 20, Deleted: true}})
	if resp, err := http.Post(srv.URL+"/m/test-secret/bob/", "application/json", bytes.NewReader(body)); err != nil || resp.StatusCode != 200 {
		t.Fatalf("post tombstone: %v %v", resp, err)
	}
	if a := get("alice"); len(a) != 1 || a[0].Deleted {
		t.Fatalf("tombstone боба снял отметку alice: %+v", a)
	}
}

// ключ пользователя — один сегмент без точек/слэшей: обход пути и мусор — 400
func TestBadUserKey(t *testing.T) {
	_, srv := newTestServer(t)
	defer srv.Close()

	for _, bad := range []string{"..", "a.b", "a%2Fb", "%2e%2e", "with%20space", "слишком-длинный-ключ-слишком-длинный-ключ-слишком-длинный-ключ-слишком"} {
		resp, err := http.Get(srv.URL + "/m/test-secret/" + bad + "/")
		if err != nil {
			t.Fatal(err)
		}
		// {user} — ровно один сегмент: слэш даёт 404 (маршрут не матчится), остальное — 400
		if resp.StatusCode != 400 && resp.StatusCode != 404 {
			t.Fatalf("ключ %q: status=%d, хочу 400/404", bad, resp.StatusCode)
		}
		if resp.StatusCode == 200 {
			t.Fatalf("ключ %q: 200 с данными", bad)
		}
	}

	// нормальные ключи проходят: uuid Plex с дефисами, числовой id
	for _, ok := range []string{"01234567-abcd-ef01-2345-6789abcdef0123", "1234567", "u_1-2"} {
		resp, err := http.Get(srv.URL + "/m/test-secret/" + ok + "/")
		if err != nil || resp.StatusCode != 200 {
			t.Fatalf("ключ %q: %v %v", ok, resp, err)
		}
	}
}

func TestPersistenceAcrossReload(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "marks.json")

	s1, err := load(path)
	if err != nil {
		t.Fatal(err)
	}
	s1.merge([]Mark{{List: "viewed", CardID: "movie:9", Updated: 5}})
	if err := s1.save(); err != nil {
		t.Fatal(err)
	}

	s2, err := load(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(s2.all()) != 1 {
		t.Fatalf("после перезагрузки: %+v", s2.all())
	}
}
