// marks — база отметок Lampa на пользователя: ручные отметки, история,
// «Просмотрено». Локальный кеш устройств и облако CUB нестабильны (viewed не
// синкается вовсе, history капит 500) — база хранит всё и восстанавливает
// устройства человека при любом старте с нуля.
//
//	GET  /m/<secret>/<user>/     — полный дамп: [{list, card, updated, deleted}]
//	POST /m/<secret>/<user>/     — слияние пачки (LWW по updated, tombstone = deleted)
//	GET  /healthz                — живость
//
// <user> — ключ пользователя (идентификатор его Plex-аккаунта, подставляет
// плагин): стор на ключ, свой JSON-файл в дата-каталоге (атомарная замена
// через rename), объёмы личные (тысячи записей), SQL не окупается.
// До 21.12.2026 стор был один на всех при публичном bootstrap — любой
// читал и писал чужие отметки; путь /m/<secret>/ больше не существует.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"
)

// Mark — одна отметка; Card хранится целиком (title нужен для
// восстановления списков на чистом устройстве и матчинга по имени)
type Mark struct {
	List    string          `json:"list"`    // viewed | history | look | thrown | book | like | wath
	CardID  string          `json:"card_id"` // "<тип>:<tmdb id>"
	Card    json.RawMessage `json:"card"`
	Updated int64           `json:"updated"` // unix ms — LWW
	Deleted bool            `json:"deleted,omitempty"`
}

type store struct {
	mu    sync.Mutex
	path  string
	Marks map[string]Mark // ключ list + "|" + card_id
}

func load(path string) (*store, error) {
	s := &store{path: path, Marks: map[string]Mark{}}

	b, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return s, nil
	}
	if err != nil {
		return nil, err
	}
	if len(b) == 0 {
		return s, nil
	}
	if err := json.Unmarshal(b, s); err != nil {
		return nil, fmt.Errorf("parse %s: %w", path, err)
	}
	if s.Marks == nil {
		s.Marks = map[string]Mark{}
	}
	return s, nil
}

// save — под атомарной заменой: пишем tmp, переименовываем
func (s *store) save() error {
	b, err := json.Marshal(s)
	if err != nil {
		return err
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.path)
}

func key(list, cardID string) string { return list + "|" + cardID }

// merge — LWW: входящая запись побеждает при updated строго больше;
// tombstone (deleted) хранится, чтобы «снять отметку» разъезжался тоже
func (s *store) merge(batch []Mark) (applied int) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, m := range batch {
		if m.List == "" || m.CardID == "" || m.Updated == 0 {
			continue
		}
		k := key(m.List, m.CardID)
		if cur, ok := s.Marks[k]; !ok || m.Updated > cur.Updated {
			s.Marks[k] = m
			applied++
		}
	}
	return applied
}

func (s *store) all() []Mark {
	s.mu.Lock()
	defer s.mu.Unlock()

	out := make([]Mark, 0, len(s.Marks))
	for _, m := range s.Marks {
		out = append(out, m)
	}
	return out
}

// vault — сторы на пользователя: /m/<secret>/<user>/ → <dir>/<user>.json,
// подгружаются лениво и держатся в памяти. Секрет в пути — только привратник
// от сканеров (он лежит в публичном bootstrap), разделение даёт <user>
type vault struct {
	mu     sync.Mutex
	dir    string
	secret string
	stores map[string]*store
}

// userKeyRe — ключ пользователя в пути: один сегмент без точек и слэшей
// (точки запретили, чтобы ".." не прошёл)
var userKeyRe = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

func newVault(dir, secret string) *vault {
	return &vault{dir: dir, secret: secret, stores: map[string]*store{}}
}

// get — стор пользователя; отсутствующий файл = пустой стор (создаётся
// первым POST): клиенту на незнакомый ключ нужен 200 с [], иначе он не
// начнёт выгружать локальные отметки
func (v *vault) get(user string) (*store, error) {
	v.mu.Lock()
	defer v.mu.Unlock()

	if s, ok := v.stores[user]; ok {
		return s, nil
	}

	s, err := load(filepath.Join(v.dir, user+".json"))
	if err != nil {
		return nil, err
	}

	v.stores[user] = s
	return s, nil
}

func (v *vault) count() int {
	v.mu.Lock()
	defer v.mu.Unlock()

	return len(v.stores)
}

// buildMux — роуты сервиса (отдельно от main для тестов)
func buildMux(v *vault) *http.ServeMux {
	mux := http.NewServeMux()

	handle := func(w http.ResponseWriter, r *http.Request) {
		// чужой секрет — 404, не раскрывая, что путь вообще есть
		if r.PathValue("secret") != v.secret {
			http.NotFound(w, r)
			return
		}

		user := r.PathValue("user")

		if !userKeyRe.MatchString(user) {
			http.Error(w, "bad user key", http.StatusBadRequest)
			return
		}

		s, err := v.get(user)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		w.Header().Set("Access-Control-Allow-Origin", "*")

		if r.Method == http.MethodGet {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(s.all())
			return
		}

		// браузерный клиент шлёт text/plain (simple request, без префлайта),
		// тело — обычный JSON
		var batch []Mark
		if err := json.NewDecoder(r.Body).Decode(&batch); err != nil {
			http.Error(w, "bad json: "+err.Error(), http.StatusBadRequest)
			return
		}

		applied := s.merge(batch)
		if err := s.save(); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"applied":` + strconv(applied) + `}`))
	}

	mux.HandleFunc("GET /m/{secret}/{user}/", handle)
	mux.HandleFunc("POST /m/{secret}/{user}/", handle)

	// прежний общий путь (без ключа пользователя) больше не отвечает данными
	mux.HandleFunc("/m/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{"error":"user key required: /m/<secret>/<user>/"}`))
	})

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "ok stores=%d\n", v.count())
	})

	return mux
}

func strconv(n int) string {
	b, _ := json.Marshal(n)
	return string(b)
}

func main() {
	addr := flag.String("addr", ":8356", "listen address")
	data := flag.String("data", "/data", "data directory")
	secret := flag.String("secret", "", "URL secret path segment (required)")
	flag.Parse()

	if *secret == "" {
		log.Fatal("marks: -secret is required")
	}
	if err := os.MkdirAll(*data, 0o700); err != nil {
		log.Fatal(err)
	}

	// общий стор прошлых версий больше не читается: это смесь отметок всех,
	// кто грузил публичный bootstrap
	if _, err := os.Stat(filepath.Join(*data, "marks.json")); err == nil {
		log.Printf("marks: legacy shared store marks.json is ignored (per-user stores since 2026-12-21), rename or remove it")
	}

	srv := &http.Server{
		Addr:              *addr,
		Handler:           buildMux(newVault(*data, *secret)),
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Printf("marks: listening on %s (per-user stores)", *addr)
	log.Fatal(srv.ListenAndServe())
}
