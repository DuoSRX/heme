class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.7.2"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.2/heme-server-v0.7.2-macos-arm64.tar.gz"
      sha256 "7f15486f2aa0ab6c9b484f71944298410f2ec7baa6679b5f5d851359fdbbae7d"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.2/heme-server-v0.7.2-linux-arm64.tar.gz"
      sha256 "ef8634483035c6bd68f8a651acfa548408e8f1a7652f8851f0afc5569e352142"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.2/heme-server-v0.7.2-linux-x86_64.tar.gz"
      sha256 "b574ad611ba1104f1ff13aea2f6f3b1740c704424c78309c76a0d49cf17c2ae0"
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
