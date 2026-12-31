class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.7.1"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.1/heme-server-v0.7.1-macos-arm64.tar.gz"
      sha256 "688fa357e1c28bb5e2fed62d651ff4116a8e2c38a501f0f41099b24f1e9d6435"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.1/heme-server-v0.7.1-linux-arm64.tar.gz"
      sha256 "2d8c1cd6d4e62baae8f1362bc5b19bec2f8dc04ada2ee5fda2d8fc9aa7f42c0f"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.1/heme-server-v0.7.1-linux-x86_64.tar.gz"
      sha256 "229f5eabab5557860212b4ae2f0fd682ecc883ed2528f2515302c0cb6d9daa09"
    end
  end

  def install
    bin.install "heme-server"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme-server #{version}", shell_output("#{bin}/heme-server --version")
  end
end
