<p align="center">
  <img src="./assets/logo.png" alt="Swish Logo" width="128" height="128" />
</p>

# Swish

**Swish** is a fast, minimal Swift-for-CLI language — built in **AUPL** ([AchillesOrg/AUPL](https://github.com/AchillesOrg/AUPL)).

Write native macOS/Linux CLI tools without `Process()`, `Pipe()`, `FileHandle`, or `CommandLine.arguments` boilerplate, with built-in Xcode-style autocompletion via `swish lsp`.

## Example (`examples/xtop.swish`)

```swift
cli xtop {
    flag --system "Show hardware and OS info" {
        print("""
        --- xtop ---
        Model: \(sys.model)
        CPU:   \(sys.cpu)
        OS:    \(sys.osVersion)
        RAM:   \(sys.memoryGB) GB
        Load:  \(sys.loadPercent)%
        """)
    }

    flag --load "Show live CPU load" {
        print("--- Live Load ---")
        repeat 5 {
            print("Load: \(sys.loadPercent)%")
            sleep(2s)
        }
    }

    flag --info "Run fastfetch" {
        print($("fastfetch"))
    }
}
```

## Quick Install

```sh
curl -fsSL https://hub.mandrusia.tech/AchillesOrg/Swish/raw/main/install.sh | sh
```

## Building Swish (with AUPL)

```sh
# Compile src/swish.aupl using the self-hosting AUPL compiler
auplc src/swish.aupl swish

# Build a .swish CLI into a native binary
./swish build examples/xtop.swish xtop
./xtop --help
./xtop --system

# Or compile and run in one command
./swish run examples/xtop.swish --system
```

## Autocompletion (`swish lsp`)

Swish ships with a built-in Language Server (`swish lsp`) written in AUPL, plus a VS Code / Cursor extension in `editors/vscode/` providing dot-completion on `sys.` (`model`, `cpu`, `osVersion`, `memoryGB`, `loadPercent`, `cores`, `hostname`, `user`) and snippets for `cli`, `flag`, `repeat`, `sleep`, and `$("...")`.
