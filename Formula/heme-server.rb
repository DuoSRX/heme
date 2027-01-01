class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.7.4"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.4/heme-server-v0.7.4-macos-arm64.tar.gz"
      sha256 "87448c0a7922c74127fe45befa54b28787497e5bcef6aac6690e97339f8c68ab"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.4/heme-server-v0.7.4-linux-arm64.tar.gz"
      sha256 "85f16c26b9d674f084a6d02f775abd8f530cee570ff578abd984edf4a54fb862"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.4/heme-server-v0.7.4-linux-x86_64.tar.gz"
      sha256 "b63ff0c7a5c4d6c4e5618c7f42c0d42a19039179a6057d5c08c3856379ed2a5f"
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
