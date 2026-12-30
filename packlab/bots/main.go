// Command packlabbot joins a local Bedrock Dedicated Server with real network clients and answers the forms add-ons show them.
// stdin: {"address": "127.0.0.1:19132", "players": [{"name", "mode": "pc|touch|konsole", "steps": [...]}]}; stdout: one JSON object per line.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/df-mc/go-nethernet/endpoint"
	"github.com/google/uuid"
	"github.com/sandertv/gophertunnel/minecraft"
	"github.com/sandertv/gophertunnel/minecraft/protocol"
	"github.com/sandertv/gophertunnel/minecraft/protocol/login"
	"github.com/sandertv/gophertunnel/minecraft/protocol/packet"
)

type Step struct {
	Wait    float64 `json:"wait"`
	Say     string  `json:"say"`
	Command string  `json:"command"`
	Form    *Answer `json:"form"`
}

type Answer struct {
	Button any     `json:"button"` // index or label; true/false for a two-button message form
	Values []any   `json:"values"` // one per input of a modal form, labels and dividers are filled in
	Close  bool    `json:"close"`
	Busy   bool    `json:"busy"`
	After  float64 `json:"after"` // seconds the player looks at the form before answering
}

type Player struct {
	Name  string `json:"name"`
	Mode  string `json:"mode"`
	Steps []Step `json:"steps"`
}

var (
	out   sync.Mutex
	start time.Time
)

func say(player, event string, more map[string]any) {
	m := map[string]any{"t": float64(time.Since(start).Milliseconds()) / 1000, "player": player, "event": event}
	for k, v := range more {
		m[k] = v
	}
	out.Lock()
	defer out.Unlock()
	b, _ := json.Marshal(m)
	fmt.Println(string(b))
}

// what scripts see as clientSystemInfo.platformType
var platformType = map[string]int{"pc": 0, "touch": 1, "konsole": 2}

// device: operating system, input mode and UI profile a real client of this kind reports
func device(mode string) (protocol.DeviceOS, int, int, string, error) {
	switch mode {
	case "pc":
		return protocol.DeviceWin32, packet.InputModeMouse, 0, "PackLab PC", nil
	case "touch":
		return protocol.DeviceIOS, packet.InputModeTouch, 0, "iPad13,4", nil
	case "konsole":
		return protocol.DeviceOrbis, packet.InputModeGamePad, 0, "PackLab Konsole", nil
	}
	return 0, 0, 0, "", fmt.Errorf("Modus unbekannt: %q (pc, touch, konsole)", mode)
}

// reply turns a wish into the bytes a client sends for this form.
func reply(form map[string]any, a *Answer) ([]byte, error) {
	kind, _ := form["type"].(string)
	switch kind {
	case "modal":
		switch v := a.Button.(type) {
		case bool:
			return json.Marshal(v)
		case float64:
			return json.Marshal(v == 0) // first button answers "true"
		case string:
			return json.Marshal(v == form["button1"])
		}
	case "form":
		var labels []string
		list, ok := form["buttons"].([]any)
		if !ok {
			list, _ = form["elements"].([]any)
		}
		for _, e := range list {
			b, _ := e.(map[string]any)
			if t, has := b["type"].(string); has && t != "button" {
				continue
			}
			labels = append(labels, fmt.Sprint(b["text"]))
		}
		switch v := a.Button.(type) {
		case float64:
			if v >= 0 && int(v) < len(labels) {
				return json.Marshal(int(v))
			}
		case string:
			for i, l := range labels {
				if l == v {
					return json.Marshal(i)
				}
			}
		}
		return nil, fmt.Errorf("Button %v gibt es nicht, vorhanden: %s", a.Button, strings.Join(labels, ", "))
	case "custom_form":
		content, _ := form["content"].([]any)
		var res []any
		n := 0
		for _, e := range content {
			c, _ := e.(map[string]any)
			switch c["type"] {
			case "label", "header", "divider":
				res = append(res, nil)
			default:
				if n >= len(a.Values) {
					return nil, fmt.Errorf("das Formular hat mehr Eingaben als die %d Werte", len(a.Values))
				}
				res = append(res, a.Values[n])
				n++
			}
		}
		if n != len(a.Values) {
			return nil, fmt.Errorf("%d Werte für %d Eingaben", len(a.Values), n)
		}
		return json.Marshal(res)
	}
	return nil, fmt.Errorf("Antwort %v passt nicht zum Formular-Typ %q", a.Button, kind)
}

func play(ctx context.Context, address string, p Player, joined *sync.WaitGroup, finished func(), leave <-chan struct{}) error {
	var once sync.Once
	done := func() { once.Do(joined.Done) }
	defer done()
	os_, input, profile, model, err := device(p.Mode)
	if err != nil {
		return err
	}
	d := minecraft.Dialer{
		IdentityData: login.IdentityData{DisplayName: p.Name, Identity: uuid.NewSHA1(uuid.NameSpaceOID, []byte("packlab:"+p.Name)).String()},
		ClientData:   login.ClientData{DeviceOS: os_, CurrentInputMode: input, DefaultInputMode: input, UIProfile: profile, DeviceModel: model, LanguageCode: "de_DE", PlatformType: platformType[p.Mode]},
	}
	// Bedrock servers since 1.26.7x speak NetherNet: WebRTC, set up over HTTP on the server port
	conn, err := d.DialContextNetwork(ctx, minecraft.NetherNet{Signaling: endpoint.NewClient()}, "http://"+address)
	if err != nil {
		return err
	}
	defer conn.Close()
	if err := conn.DoSpawnContext(ctx); err != nil {
		return err
	}
	say(p.Name, "joined", map[string]any{"mode": p.Mode})
	data := conn.GameData()

	forms := make(chan *packet.ModalFormRequest, 32)
	dead := make(chan error, 1)
	go func() {
		for {
			pk, err := conn.ReadPacket()
			if err != nil {
				dead <- err
				return
			}
			switch q := pk.(type) {
			case *packet.ModalFormRequest:
				forms <- q
			case *packet.Text:
				say(p.Name, "text", map[string]any{"message": q.Message, "parameters": q.Parameters})
			case *packet.Disconnect:
				say(p.Name, "kicked", map[string]any{"message": q.Message})
			}
		}
	}()
	stop := make(chan struct{})
	defer close(stop)
	go func() { // a client reports its input every tick; scripts read the input mode from it
		tick := time.NewTicker(50 * time.Millisecond)
		defer tick.Stop()
		for n := 1; ; n++ {
			select {
			case <-stop:
				return
			case <-tick.C:
				_ = conn.WritePacket(&packet.PlayerAuthInput{Position: data.PlayerPosition, Yaw: data.Yaw, HeadYaw: data.Yaw, InputData: protocol.InputFlags{},
					InputMode: uint32(input), PlayMode: packet.PlayModeNormal, InteractionModel: packet.InteractionModelCrosshair, Tick: uint64(n)})
			}
		}
	}()
	time.Sleep(time.Second) // the server has the player a moment after spawning
	say(p.Name, "ready", nil)
	done()
	joined.Wait() // all players are there before anyone acts

	for _, s := range p.Steps {
		switch {
		case s.Wait > 0:
			time.Sleep(time.Duration(s.Wait * float64(time.Second)))
		case s.Say != "":
			_ = conn.WritePacket(&packet.Text{TextType: packet.TextTypeChat, SourceName: p.Name, Message: s.Say, XUID: conn.IdentityData().XUID})
		case s.Command != "":
			_ = conn.WritePacket(&packet.CommandRequest{CommandLine: s.Command, CommandOrigin: protocol.CommandOrigin{Origin: protocol.CommandOriginPlayer, UUID: uuid.New()}, Version: "latest"})
		case s.Form != nil:
			select {
			case f := <-forms:
				var form map[string]any
				if err := json.Unmarshal(f.FormData, &form); err != nil {
					return fmt.Errorf("Formular nicht lesbar: %w", err)
				}
				say(p.Name, "form", map[string]any{"id": f.FormID, "form": form})
				time.Sleep(time.Duration(s.Form.After * float64(time.Second)))
				res := &packet.ModalFormResponse{FormID: f.FormID}
				sent := map[string]any{"id": f.FormID}
				switch {
				case s.Form.Close:
					res.CancelReason = protocol.Option(uint8(packet.ModalFormCancelReasonUserClosed))
					sent["cancel"] = "closed"
				case s.Form.Busy:
					res.CancelReason = protocol.Option(uint8(packet.ModalFormCancelReasonUserBusy))
					sent["cancel"] = "busy"
				default:
					b, err := reply(form, s.Form)
					if err != nil {
						say(p.Name, "error", map[string]any{"message": err.Error()})
						res.CancelReason = protocol.Option(uint8(packet.ModalFormCancelReasonUserClosed))
						sent["cancel"] = "closed"
						break
					}
					res.ResponseData = protocol.Option(b)
					sent["data"] = string(b)
				}
				if err := conn.WritePacket(res); err != nil {
					return err
				}
				say(p.Name, "sent", sent)
			case err := <-dead:
				return err
			case <-time.After(20 * time.Second):
				say(p.Name, "error", map[string]any{"message": "nach 20 s kam kein Formular"})
			}
		}
	}
	say(p.Name, "finished", nil)
	finished()
	select {
	case <-leave:
	case err := <-dead:
		return err
	}
	return nil
}

func main() {
	var cfg struct {
		Address string   `json:"address"`
		Linger  float64  `json:"linger"`
		Players []Player `json:"players"`
	}
	if err := json.NewDecoder(os.Stdin).Decode(&cfg); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	start = time.Now()
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Minute)
	defer cancel()
	var joined, all, acting sync.WaitGroup
	leave := make(chan struct{})
	joined.Add(len(cfg.Players))
	for _, p := range cfg.Players {
		all.Add(1)
		acting.Add(1)
		var once sync.Once
		fin := func() { once.Do(acting.Done) }
		go func(p Player) {
			defer all.Done()
			defer fin()
			if err := play(ctx, cfg.Address, p, &joined, fin, leave); err != nil {
				say(p.Name, "error", map[string]any{"message": err.Error()})
			}
		}(p)
		time.Sleep(300 * time.Millisecond)
	}
	acting.Wait()
	time.Sleep(time.Duration(cfg.Linger * float64(time.Second))) // the server still handles the last answers
	close(leave)
	all.Wait()
}
