class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.4.2"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.2/heme-v0.4.2-macos-arm64.tar.gz"
      sha256 "fcc4a2e5b888a2bd8fce7f747bb8020e1a70aea30f32248b47564886cc559e4a"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.2/heme-v0.4.2-linux-arm64.tar.gz"
      sha256 "fcd6c7fb92b8a9fc5eb5a19684f4170a66f9e9efd174ed2d8febc357a7ee3998"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.2/heme-v0.4.2-linux-x86_64.tar.gz"
      sha256 "40c25c21fa3d19d24a84ca74d36ab870b95cea140b19af02a6f97dbfca555c4e"
    end
  end

  def install
    bin.install "heme"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme #{version}", shell_output("#{bin}/heme --version")
  end
end
