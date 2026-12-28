class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.5.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.5.0/heme-server-v0.5.0-macos-arm64.tar.gz"
      sha256 "8aa05dc9ca27086f5676c517a96e1546492c2169664adbbad65fad6a5bf6d075"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.5.0/heme-server-v0.5.0-linux-arm64.tar.gz"
      sha256 "463ef60b06e394c70e091bc68d4ae4251393c08dcae6e8c21e1f950cc53b6bc5"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.5.0/heme-server-v0.5.0-linux-x86_64.tar.gz"
      sha256 "7cedeff7c7d1275f827825d5e35a18a53b5875445ef2e3aca01c827309fdc92f"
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
