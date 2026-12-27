class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.4.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.0/heme-server-v0.4.0-macos-arm64.tar.gz"
      sha256 "5040cf7f408de95409ee12600cac053e4e35f4c716822007eee44d779d9b6cc6"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.0/heme-server-v0.4.0-linux-arm64.tar.gz"
      sha256 "9f82c8767dc70e2f92276fc1a5fca38c9286fa0d6722b3908d814c593e210f45"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.0/heme-server-v0.4.0-linux-x86_64.tar.gz"
      sha256 "b4b29655772a150901076e642ec5b0d1565a92e9c6dcf92ac999a1b0e6d056ed"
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
